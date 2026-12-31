// Les Baux Kinés — hôte Windows léger (WinForms + Microsoft Edge WebView2)
// Compilé avec le compilateur C# 5 fourni par Windows (.NET Framework 4.8) : voir build.ps1
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Les Baux Kinés")]
[assembly: AssemblyProduct("Les Baux Kinés")]
[assembly: AssemblyDescription("Contrats de remplacement masseur-kinésithérapeute")]
[assembly: AssemblyCopyright("Les Baux Kinés")]

namespace LesBauxKines
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            bool created;
            // Instance de test (dossier de données séparé) : verrou distinct pour ne pas gêner l’application réelle
            string testDir = Environment.GetEnvironmentVariable("LBK_DATA_DIR");
            string lockName = "LesBauxKines-instance-unique" + (testDir != null ? "-test-" + ((uint)testDir.ToLowerInvariant().GetHashCode()).ToString("x") : "");
            string relaunch = null;
            int browserPid = 0;
            using (var mutex = new Mutex(true, lockName, out created))
            {
                if (!created)
                {
                    // Déjà lancée (peut-être cachée dans la zone de notification) : on lui demande de se montrer
                    try { using (var ev = EventWaitHandle.OpenExisting(lockName + "-afficher")) ev.Set(); }
                    catch { Native.FocusExisting(); }
                    return;
                }
                MainForm.SignalAfficher = new EventWaitHandle(false, EventResetMode.AutoReset, lockName + "-afficher");
                MainForm.SignalQuitter = new EventWaitHandle(false, EventResetMode.AutoReset, lockName + "-quitter"); // l'installateur demande une fermeture propre
                // Dossier courant hors du dossier d'installation : les processus WebView2 en héritent,
                // et ils ne doivent pas bloquer le remplacement des fichiers lors d'une mise à jour
                try { Directory.SetCurrentDirectory(Path.GetTempPath()); } catch { }
                MainForm.CleanupOldFiles();
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainForm());
                relaunch = MainForm.RelaunchExe;
                browserPid = MainForm.BrowserPid;
                mutex.ReleaseMutex();
            }
            // Après une mise à jour : on attend la fin du moteur WebView2 puis on relance la nouvelle version
            if (relaunch != null)
            {
                if (browserPid > 0) { try { Process.GetProcessById(browserPid).WaitForExit(10000); } catch { } }
                Thread.Sleep(300);
                var psi = new ProcessStartInfo(relaunch) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(relaunch) };
                psi.EnvironmentVariables["LBK_REPRISE"] = MainForm.RelaunchEtat ?? "";
                try { Process.Start(psi); } catch { }
            }
        }
    }

    class MainForm : Form
    {
        const string AppHost = "app.lesbauxkines";
        const string AppName = "Les Baux Kinés";
        readonly WebView2 web;
        readonly WebView2 pdfWeb;
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 1000 };
        readonly string appDir = AppDomain.CurrentDomain.BaseDirectory;
        // LBK_DATA_DIR : dossier de données alternatif (tests)
        readonly string dataDir = Environment.GetEnvironmentVariable("LBK_DATA_DIR") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), AppName);
        readonly UTF8Encoding utf8 = new UTF8Encoding(false);
        readonly SemaphoreSlim pdfLock = new SemaphoreSlim(1, 1);

        string DataFile { get { return Path.Combine(dataDir, "les-baux-kines-data.json"); } }
        // Agenda des rendez-vous (patients, rendez-vous) : fichier séparé, il peut devenir volumineux
        string AgendaFile { get { return Path.Combine(dataDir, "agenda.json"); } }
        readonly object agendaGate = new object();

        public MainForm()
        {
            Text = AppName;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(0xf6, 0xf3, 0xee);
            if (reprise != "") WindowState = FormWindowState.Minimized;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            // WebView caché (derrière la vue principale) servant uniquement à produire les PDF
            pdfWeb = new WebView2 { Location = new Point(0, 0), Size = new Size(900, 1200) };
            web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
            Controls.Add(pdfWeb);
            Controls.Add(web);
            web.BringToFront();
            CreerIconeNotification();
            Load += async (s, e) => { SizeForScreen(); await Demarrer(); };
        }

        // ---------------- Démarrage avec Windows ----------------
        // Clé Run de l'utilisateur : « "…\Les Baux Kinés.exe" --tray » → démarrage caché dans la zone de notification.
        // En test (LBK_DATA_DIR), clé à part pour ne pas toucher au démarrage réel de Windows.
        readonly bool demarrageCache = Environment.GetCommandLineArgs().Skip(1).Any(a => string.Equals(a, "--tray", StringComparison.OrdinalIgnoreCase));
        bool premierAffichage, demarre;
        const string RunName = "Les Baux Kinés";
        static string RunKey
        {
            get { return Environment.GetEnvironmentVariable("LBK_DATA_DIR") != null ? @"Software\Les Baux Kines TEST\Run" : @"Software\Microsoft\Windows\CurrentVersion\Run"; }
        }

        async Task Demarrer()
        {
            if (demarre) return;
            demarre = true;
            await InitAsync();
        }

        protected override void SetVisibleCore(bool value)
        {
            // Lancé par Windows à l'ouverture de session : la fenêtre reste cachée, l'application démarre quand même
            if (demarrageCache && !premierAffichage && value)
            {
                premierAffichage = true;
                if (!IsHandleCreated) CreateHandle();
                base.SetVisibleCore(false);
                BeginInvoke((Action)(async () => { await Demarrer(); }));
                return;
            }
            premierAffichage = true;
            base.SetVisibleCore(value);
        }

        static bool AutostartActif()
        {
            try
            {
                using (var k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(RunKey))
                    return k != null && k.GetValue(RunName) is string;
            }
            catch { return false; }
        }

        static bool SetAutostart(bool actif)
        {
            using (var k = Microsoft.Win32.Registry.CurrentUser.CreateSubKey(RunKey))
            {
                // Chemin réécrit à chaque démarrage : suit l'application si elle est déplacée (version portable)
                if (actif) k.SetValue(RunName, "\"" + Application.ExecutablePath + "\" --tray");
                else k.DeleteValue(RunName, false);
            }
            return AutostartActif();
        }

        // ---------------- Zone de notification (system tray) ----------------
        // La croix cache la fenêtre : l'application reste active (synchronisation, application mobile).
        // « Quitter » (menu de l'icône) la ferme vraiment. Réglage dans Paramètres (app:setTray).
        public static EventWaitHandle SignalAfficher, SignalQuitter;
        NotifyIcon tray;
        bool quitter, resterActif = true, bulleMontree;

        void CreerIconeNotification()
        {
            var menu = new ContextMenuStrip();
            var ouvrir = new ToolStripMenuItem("Ouvrir " + AppName, null, (s, e) => Afficher());
            ouvrir.Font = new Font(ouvrir.Font, FontStyle.Bold);
            menu.Items.Add(ouvrir);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(new ToolStripMenuItem("Quitter", null, (s, e) => Quitter()));
            ViderPdfTemp(0);
            // Arrêt forcé (mise à jour, plantage, essais) : Windows garde l'ancienne icône jusqu'au passage de la souris
            bool essai = Environment.GetEnvironmentVariable("LBK_DATA_DIR") != null, visible = !essai || Environment.GetEnvironmentVariable("LBK_ICONE") == "1";
            if (visible) { Native.EffacerIconesMortes(); var encore = new System.Windows.Forms.Timer { Interval = 3000 }; encore.Tick += (s, e) => { encore.Stop(); encore.Dispose(); Native.EffacerIconesMortes(); }; encore.Start(); }
            tray = new NotifyIcon
            {
                Icon = Icon ?? SystemIcons.Application,
                Text = AppName + (Environment.GetEnvironmentVariable("LBK_DATA_DIR") != null ? " (test)" : ""),
                ContextMenuStrip = menu,
                Visible = visible, // essais : pas d'icône
            };
            tray.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) Afficher(); };
            tray.BalloonTipClicked += (s, e) => Afficher();
            if (SignalAfficher != null)
            {
                var t = new Thread(() =>
                {
                    while (true)
                    {
                        try { SignalAfficher.WaitOne(); } catch { return; }
                        try { if (IsHandleCreated && !IsDisposed) BeginInvoke((Action)Afficher); } catch { }
                    }
                }) { IsBackground = true, Name = "LBK-afficher" };
                t.Start();
            }
            if (SignalQuitter != null)
            {
                var q = new Thread(() =>
                {
                    try { SignalQuitter.WaitOne(); if (IsHandleCreated && !IsDisposed) BeginInvoke((Action)Quitter); } catch { }
                }) { IsBackground = true, Name = "LBK-quitter" };
                q.Start();
            }
        }

        void Afficher()
        {
            if (IsDisposed) return;
            if (!Visible) Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate();
            BringToFront();
        }

        public void Quitter()
        {
            quitter = true;
            Close();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            // Croix ou Alt+F4 : on cache seulement. Arrêt de Windows, Gestionnaire des tâches, mise à jour : on ferme.
            if (!quitter && resterActif && e.CloseReason == CloseReason.UserClosing && tray != null)
            {
                e.Cancel = true;
                Hide();
                if (!bulleMontree)
                {
                    bulleMontree = true;
                    try { tray.ShowBalloonTip(6000, AppName + " reste active", "Synchronisation et application mobile continuent en arrière-plan. Cliquez sur l'icône pour rouvrir ; clic droit › Quitter pour fermer.", ToolTipIcon.Info); } catch { }
                }
                return;
            }
            base.OnFormClosing(e);
        }

        // Plein écran de l'agenda : fenêtre sans bordure sur tout l'écran, puis retour à l'état précédent
        FormWindowState etatAvantPlein = FormWindowState.Normal;
        void PleinEcran(bool oui)
        {
            if (oui == (FormBorderStyle == FormBorderStyle.None)) return;
            if (oui)
            {
                etatAvantPlein = WindowState;
                WindowState = FormWindowState.Normal; // sinon la barre des tâches reste visible
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.Sizable;
                WindowState = etatAvantPlein == FormWindowState.Minimized ? FormWindowState.Normal : etatAvantPlein;
            }
        }

        void SizeForScreen()
        {
            float k = DeviceDpi / 96f;
            Rectangle wa = Screen.FromControl(this).WorkingArea;
            // Taille minimale raisonnable, jamais plus grande que l’écran (sinon la fenêtre déborde)
            MinimumSize = new Size(Math.Min((int)(760 * k), wa.Width), Math.Min((int)(520 * k), wa.Height));
            Size = new Size(Math.Min((int)(1280 * k), wa.Width), Math.Min((int)(860 * k), wa.Height));
            Location = new Point(wa.Left + (wa.Width - Width) / 2, wa.Top + (wa.Height - Height) / 2);
        }

        async Task InitAsync()
        {
            string testDir = Environment.GetEnvironmentVariable("LBK_DATA_DIR");
            string udf = testDir != null ? Path.Combine(testDir, "WebView2")
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Les Baux Kines", "WebView2");
            try
            {
                // Fenêtre cachée dans la zone de notification : pas de ralentissement des minuteries de la page
                var opts = new CoreWebView2EnvironmentOptions("--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --autoplay-policy=no-user-gesture-required");
                var env = await CoreWebView2Environment.CreateAsync(null, udf, opts);
                await web.EnsureCoreWebView2Async(env);
                await pdfWeb.EnsureCoreWebView2Async(env);
            }
            catch (Exception ex)
            {
                var r = MessageBox.Show(this,
                    "Le composant Microsoft Edge WebView2 est nécessaire et n'a pas été trouvé sur cet ordinateur.\n\n" +
                    "Voulez-vous ouvrir la page de téléchargement de Microsoft ?\n(installation gratuite, une seule fois)\n\nDétail : " + ex.Message,
                    AppName, MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
                if (r == DialogResult.Yes) OpenExternal("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
                Quitter();
                return;
            }

            CoreWebView2 cw = web.CoreWebView2;
            cw.SetVirtualHostNameToFolderMapping(AppHost, Path.Combine(appDir, "renderer"), CoreWebView2HostResourceAccessKind.Deny);
            cw.Settings.IsStatusBarEnabled = false;
            cw.Settings.IsGeneralAutofillEnabled = false;
            cw.Settings.IsPasswordAutosaveEnabled = false;
            cw.WebMessageReceived += OnWebMessage;
            cw.NewWindowRequested += (s, e) => { e.Handled = true; OpenExternal(e.Uri); };
            cw.NavigationStarting += (s, e) =>
            {
                if (!e.Uri.StartsWith("https://" + AppHost + "/", StringComparison.OrdinalIgnoreCase) && !e.Uri.StartsWith("about:") && !e.Uri.StartsWith("data:"))
                {
                    e.Cancel = true;
                    OpenExternal(e.Uri);
                }
            };
            cw.DocumentTitleChanged += (s, e) => { Text = AppName; };
            // Page arrêtée (mémoire saturée…) : rechargée depuis les fichiers, trois fois par heure au plus
            cw.ProcessFailed += (s, e) =>
            {
                if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited) return;
                pannes.RemoveAll(d => d < DateTime.UtcNow.AddHours(-1));
                if (pannes.Count >= 3) return;
                pannes.Add(DateTime.UtcNow);
                BeginInvoke((Action)(() => { try { web.CoreWebView2.Reload(); } catch { } }));
            };
            StartLan();
            web.Source = new Uri("https://" + AppHost + "/index.html");
        }

        // ---------------- Synchronisation directe entre PC (Reseau.cs) ----------------
        Lan lan;

        // Fermeture : ports réseau libérés tout de suite (avant la relance après une mise à jour)
        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            try { if (lan != null) lan.Stop(); } catch { }
            try { if (mdns != null) mdns.Stop(); } catch { }
            try { if (relais != null) relais.Arreter(); } catch { }
            try { if (tray != null) { tray.Visible = false; tray.Dispose(); } } catch { }
            base.OnFormClosed(e);
        }
        int lanSeq;
        readonly Dictionary<int, TaskCompletionSource<string>> lanWait = new Dictionary<int, TaskCompletionSource<string>>();

        void StartLan()
        {
            lan = new Lan(dataDir, Environment.GetEnvironmentVariable("LBK_DATA_DIR") != null);
            lan.Emit = PostEvent;
            lan.OnFichier = RecevoirFichier;
            lan.DossierReception = Reception; // Passe-plat : fichiers reçus posés sur le Bureau, ou dans le dossier choisi
            lan.OnIncoming = (payload) => AttendreInterface("lan:incoming", new Dictionary<string, object> { { "payload", payload } }, "L'autre PC n'a pas répondu à temps.");
            // E-mails : envoyés par un seul PC du cabinet ; compte et mot de passe recopiés sur les PC associés
            lan.OnMail = (payload) => json.Serialize(EnvoyerMail(json.Deserialize<Dictionary<string, object>>(payload)));
            lan.OnSms = (payload) => AttendreInterface("lan:sms", new Dictionary<string, object> { { "payload", payload } }, "L'autre PC n'a pas répondu à temps.");
            lan.OnCompte = async (payload) =>
            {
                var d = json.Deserialize<Dictionary<string, object>>(payload);
                string mdp = Str(d, "mdp");
                d.Remove("mdp");
                string r = await AttendreInterface("lan:compte", new Dictionary<string, object> { { "payload", json.Serialize(d) } }, "L'autre PC n'a pas répondu à temps.");
                if (r == "oui") EcrireSecret("smtp", mdp);
                return r;
            };
            // Appli mobile : servie sur le même port que la synchronisation
            mobile = new MobileServer(dataDir, Path.Combine(appDir, "mobile"), lan.TcpPort);
            mobile.Emit = PostEvent;
            mobile.OnApi = (route, data) => AttendreInterface("mobile:request", new Dictionary<string, object> { { "route", route }, { "data", data } }, "Le PC n'a pas répondu à temps.");
            lan.Mobile = mobile;
            relais = new Relais(mobile, lan.TcpPort + 2);
            mobile.PcAbsent = () => lan.UnAbsent;
            lan.Start();
            // Nom fixe « baux-kines.local » (en test : seulement si LBK_MDNS_NAME est indiqué)
            string nomMdns = Environment.GetEnvironmentVariable("LBK_MDNS_NAME") ?? (Environment.GetEnvironmentVariable("LBK_DATA_DIR") == null ? "baux-kines" : null);
            if (!string.IsNullOrEmpty(nomMdns))
            {
                mdns = new Mdns(nomMdns + ".local");
                mdns.Start();
                if (mdns.Erreur == null) mobile.NomReseau = mdns.Nom; else mobile.NomErreur = mdns.Erreur;
            }
        }
        MobileServer mobile;
        Relais relais; // accès par un nom de domaine : ne démarre que si le cabinet a activé l'option
        // Version de l'appli Android SMS fournie avec ce PC (mobile/lbk-sms.json)
        string VersionAppliSms()
        {
            try { return System.Text.RegularExpressions.Regex.Match(File.ReadAllText(Path.Combine(appDir, "mobile", "lbk-sms.json")), "\"versionName\"\\s*:\\s*\"([^\"]+)\"").Groups[1].Value; }
            catch { return ""; }
        }
        Mdns mdns;

        // Passe-plat : dossier choisi sur ce PC (Paramètres) ; le Bureau s'il n'y en a pas, ou s'il est introuvable (disque réseau débranché…)
        static string dossierPP = "";
        static string Reception() { string d = dossierPP; return !string.IsNullOrEmpty(d) && Directory.Exists(d) ? d : Bureau(); }
        static string DossierDit(string f) { string d = Path.GetDirectoryName(f); return string.Equals(d, Bureau().TrimEnd('\\'), StringComparison.OrdinalIgnoreCase) ? "" : Path.GetFileName(d) == "" ? d : Path.GetFileName(d); }

        static string Bureau()
        {
            return Environment.GetEnvironmentVariable("LBK_DESKTOP_DIR") ?? Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        }

        // Enregistre un fichier dans un dossier sans écraser : « nom.pdf », sinon « nom (2).pdf »…
        static string EcrireSansEcraser(string dir, string nom, byte[] data)
        {
            Directory.CreateDirectory(dir);
            foreach (char ch in Path.GetInvalidFileNameChars()) nom = nom.Replace(ch.ToString(), "");
            if (string.IsNullOrWhiteSpace(nom)) nom = "Scan.pdf";
            string bas = Path.GetFileNameWithoutExtension(nom), ext = Path.GetExtension(nom);
            string f = Path.Combine(dir, nom);
            for (int i = 2; File.Exists(f); i++) f = Path.Combine(dir, bas + " (" + i + ")" + ext);
            File.WriteAllBytes(f, data);
            return f;
        }

        // Document scanné reçu d'un autre PC du cabinet (téléphone connecté à cet autre PC) : posé sur le Bureau
        string RecevoirFichier(string payload)
        {
            var d = json.Deserialize<Dictionary<string, object>>(payload);
            string nom = d.ContainsKey("nom") ? d["nom"] as string : null;
            byte[] data = Convert.FromBase64String((string)d["data"]);
            string f = EcrireSansEcraser(Reception(), nom ?? "Scan.pdf", data);
            PostEvent("lan:fichier", new Dictionary<string, object> { { "path", f }, { "telephone", d.ContainsKey("telephone") ? d["telephone"] : null } });
            return json.Serialize(new Dictionary<string, object> { { "ok", true }, { "fichier", Path.GetFileName(f) }, { "dossier", DossierDit(f) }, { "pc", Environment.MachineName } });
        }

        // Requête traitée par l'interface (qui répond avec « lan:reply »)
        async Task<string> AttendreInterface(string ev, Dictionary<string, object> data, string delai)
        {
            var tcs = new TaskCompletionSource<string>();
            int id;
            lock (lanWait) { id = ++lanSeq; lanWait[id] = tcs; }
            data["req"] = id;
            PostEvent(ev, data);
            var done = await Task.WhenAny(tcs.Task, Task.Delay(45000));
            lock (lanWait) lanWait.Remove(id);
            if (done != tcs.Task) throw new Exception(delai);
            return await tcs.Task;
        }

        // Évènement envoyé à l'interface (depuis n'importe quel fil)
        void PostEvent(string ev, object data)
        {
            if (!IsHandleCreated || IsDisposed) return;
            string msg = json.Serialize(new Dictionary<string, object> { { "event", ev }, { "data", data } });
            try { BeginInvoke((Action)(() => { if (web.CoreWebView2 != null) web.CoreWebView2.PostWebMessageAsString(msg); })); } catch { }
        }

        // ---------------- Pont JavaScript <-> hôte ----------------
        async void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            var resp = new Dictionary<string, object>();
            try
            {
                var msg = json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
                resp["id"] = msg["id"];
                object args;
                msg.TryGetValue("args", out args);
                try
                {
                    // Fichiers glissés dans la fenêtre : leurs chemins arrivent avec le message (postMessageWithAdditionalObjects)
                    if ((string)msg["cmd"] == "fs:depot") resp["result"] = CheminsDeposes(e);
                    else resp["result"] = await HandleCommand((string)msg["cmd"], args);
                    resp["ok"] = true;
                }
                catch (Exception ex)
                {
                    resp["ok"] = false;
                    resp["error"] = ex.Message;
                }
            }
            catch (Exception ex)
            {
                resp["ok"] = false;
                resp["error"] = "Message invalide : " + ex.Message;
            }
            web.CoreWebView2.PostWebMessageAsString(json.Serialize(resp));
        }

        static List<object> CheminsDeposes(CoreWebView2WebMessageReceivedEventArgs e)
        {
            var l = new List<object>();
            var objs = e.AdditionalObjects;
            if (objs == null) return l;
            foreach (object o in objs)
            {
                var f = o as CoreWebView2File;
                if (f != null && !string.IsNullOrEmpty(f.Path)) l.Add(InfoFichier(f.Path));
            }
            return l;
        }

        // Contenu d'un dossier à envoyer par le Passe-plat : fichiers (chemin relatif « Dossier/sous/fichier »)
        // et sous-dossiers vides. Ignorés : liens/jonctions (boucles), fichiers système cachés (desktop.ini,
        // Thumbs.db), fichiers provisoires « ~lbk-*.part », et ce qui est illisible (compté dans « ignores »).
        static Dictionary<string, object> ListerDossier(string chemin)
        {
            var racine = new DirectoryInfo((chemin ?? "").TrimEnd('\\', '/'));
            if (!racine.Exists) throw new Exception("Dossier introuvable : " + chemin);
            var elements = new List<object>();
            long total = 0;
            int ignores = 0, nbFichiers = 0;
            var pile = new Stack<Tuple<DirectoryInfo, string>>();
            pile.Push(Tuple.Create(racine, racine.Name));
            while (pile.Count > 0)
            {
                var cur = pile.Pop();
                FileSystemInfo[] contenu;
                try { contenu = cur.Item1.GetFileSystemInfos(); }
                catch { ignores++; continue; }
                bool vide = true;
                foreach (var fsi in contenu.OrderBy(x => x.Name, StringComparer.OrdinalIgnoreCase))
                {
                    var a = fsi.Attributes;
                    if ((a & FileAttributes.ReparsePoint) != 0) { ignores++; continue; }
                    if ((a & FileAttributes.Hidden) != 0 && (a & FileAttributes.System) != 0) continue;
                    string rel = cur.Item2 + "/" + fsi.Name;
                    var di = fsi as DirectoryInfo;
                    if (di != null) { vide = false; pile.Push(Tuple.Create(di, rel)); continue; }
                    if (fsi.Name.StartsWith("~lbk-", StringComparison.OrdinalIgnoreCase) && fsi.Name.EndsWith(".part", StringComparison.OrdinalIgnoreCase)) continue;
                    long t = ((FileInfo)fsi).Length;
                    vide = false;
                    nbFichiers++;
                    total += t;
                    elements.Add(new Dictionary<string, object> { { "chemin", fsi.FullName }, { "rel", rel }, { "taille", t } });
                }
                if (vide) elements.Add(new Dictionary<string, object> { { "chemin", cur.Item1.FullName }, { "rel", cur.Item2 }, { "taille", 0L }, { "repertoire", true } });
            }
            return new Dictionary<string, object> { { "nom", racine.Name }, { "chemin", racine.FullName }, { "elements", elements }, { "total", total }, { "fichiers", nbFichiers }, { "ignores", ignores } };
        }

        static Dictionary<string, object> InfoFichier(string p)
        {
            bool dossier = Directory.Exists(p);
            long taille = 0;
            try { if (!dossier && File.Exists(p)) taille = new FileInfo(p).Length; } catch { }
            return new Dictionary<string, object> { { "chemin", p }, { "nom", Path.GetFileName(p.TrimEnd('\\', '/')) }, { "taille", taille }, { "dossier", dossier }, { "existe", dossier || File.Exists(p) } };
        }

        static string Str(object args, string key)
        {
            var d = args as Dictionary<string, object>;
            object v;
            if (d == null || !d.TryGetValue(key, out v) || v == null) return null;
            return Convert.ToString(v);
        }

        async Task<object> HandleCommand(string cmd, object args)
        {
            switch (cmd)
            {
                case "data:load": { ThreadPool.QueueUserWorkItem(_ => SauvegardeJour(false)); return LoadData(); }
                case "data:save": SaveData((string)args); return true;
                case "backup:list": return ListeSauvegardes();
                case "backup:now": return await Task.Run(() => SauvegardeJour(true));
                case "backup:restore": { string nom = (string)args; return await Task.Run(() => RestaurerSauvegarde(nom)); }
                case "agenda:load": return LoadAgenda();
                case "agenda:save": { string s = (string)args; await Task.Run(() => SaveAgenda(s)); return true; }
                case "agenda:archiver": { string an = Str(args, "annee"), js = Str(args, "json"); return await Task.Run(() => ArchiverAgenda(an, js)); }
                case "agenda:archive": return LireArchive(Str(args, "annee"));
                case "agenda:archives": return ListeArchives();
                case "ical:lire": { string iu = Str(args, "url"); return await Task.Run(() => LireIcal(iu)); }
                case "fs:lireTexte": return LireTexte(Str(args, "chemin"));
                case "dialog:pickImport":
                {
                    using (var dlg = new OpenFileDialog())
                    {
                        dlg.Title = "Choisir le fichier à importer";
                        dlg.Filter = "Fichiers de données (CSV, texte)|*.csv;*.txt;*.tsv|Tous les fichiers (*.*)|*.*";
                        string dl = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
                        dlg.InitialDirectory = Directory.Exists(dl) ? dl : Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                        return dlg.ShowDialog(this) == DialogResult.OK ? dlg.FileName : null;
                    }
                }
                case "tailscale:etat": return await Task.Run(() => TailscaleEtat());
                case "relais:etat": return relais.Etat(LireSecret("tunnel") != null);
                case "relais:regler":
                {
                    bool actif = Str(args, "actif") == "1"; string saisi = Str(args, "jeton");
                    if (!string.IsNullOrEmpty(saisi))
                    {
                        string j = Relais.LireJeton(saisi);
                        if (j == null) throw new Exception("Jeton non reconnu : copiez la commande entière donnée par Cloudflare.");
                        EcrireSecret("tunnel", j);
                    }
                    relais.Regler(actif, LireSecret("tunnel"));
                    return relais.Etat(LireSecret("tunnel") != null);
                }
                case "relais:oublier": EcrireSecret("tunnel", ""); relais.Regler(Str(args, "actif") == "1", null); return true;
                case "relais:verifier": { string dom = Str(args, "domaine"); return await Task.Run(() => Relais.Verifier(dom)); }
                case "app:eveil": GarderEveille(args is bool && (bool)args); return true;
                case "mail:send": { var am = args as Dictionary<string, object>; return await Task.Run(() => EnvoyerMail(am)); }
                case "push:send": { string pu = Str(args, "url"), pc = Str(args, "corps"), pa = Str(args, "autorisation"); return await Task.Run(() => EnvoyerPush(pu, pc, pa)); }
                case "secret:set": EcrireSecret(Str(args, "nom"), Str(args, "valeur")); return true;
                case "secret:has": return LireSecret(Str(args, "nom")) != null;
                case "app:info":
                    return new Dictionary<string, object> {
                        { "version", AppVersion.Value },
                        { "dataFile", DataFile },
                        { "documents", Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments) },
                        { "desktop", Environment.GetEnvironmentVariable("LBK_DESKTOP_DIR") ?? Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory) },
                        { "machine", Environment.MachineName },
                        { "smsAppli", VersionAppliSms() },
                    };
                // Synchronisation entre PC : fichier partagé dans un dossier réseau (lu/écrit hors du fil de l'interface)
                case "sync:read":
                {
                    string dir = Str(args, "dir");
                    return await Task.Run(() => SyncRead(dir));
                }
                case "sync:write":
                {
                    string dir = Str(args, "dir"), content = Str(args, "content");
                    await Task.Run(() => SyncWrite(dir, content));
                    return true;
                }
                case "data:export": return ExportData((string)args);
                case "data:import": return ImportData();
                case "dialog:chooseDir": return FolderPicker.Pick(Handle, Str(args, "title") ?? "Choisir un dossier", Str(args, "defaultPath"));
                case "shell:openPath":
                {
                    string p = args as string;
                    if (string.IsNullOrEmpty(p) || (!File.Exists(p) && !Directory.Exists(p))) return "introuvable";
                    Process.Start(new ProcessStartInfo(p) { UseShellExecute = true });
                    return "";
                }
                // Manuels fournis avec l'application
                case "app:manuel":
                {
                    string nom = args as string;
                    if (nom != "Mode-d-emploi.pdf" && nom != "Manuel-d-installation.pdf") return "introuvable";
                    string p = Path.Combine(appDir, "docs", nom);
                    if (!File.Exists(p)) return "introuvable";
                    Process.Start(new ProcessStartInfo(p) { UseShellExecute = true });
                    return "";
                }
                case "shell:showItem":
                {
                    string p = args as string;
                    if (!string.IsNullOrEmpty(p) && File.Exists(p)) { Process.Start("explorer.exe", "/select,\"" + p + "\""); return true; }
                    string dir = string.IsNullOrEmpty(p) ? null : Path.GetDirectoryName(p);
                    if (dir != null && Directory.Exists(dir)) { Process.Start(new ProcessStartInfo(dir) { UseShellExecute = true }); return true; }
                    return false;
                }
                case "fs:exists":
                {
                    string p = args as string;
                    return !string.IsNullOrEmpty(p) && (File.Exists(p) || Directory.Exists(p));
                }
                case "path:resolve":
                {
                    string baseDir = Str(args, "baseDir"), sub = Str(args, "subDir"), name = Str(args, "fileName");
                    string dir = string.IsNullOrEmpty(sub) ? baseDir : Path.Combine(baseDir, sub);
                    return new Dictionary<string, object> { { "dir", dir }, { "file", Path.Combine(dir, name ?? "") } };
                }
                case "pdf:generate": return await GeneratePdf(args as Dictionary<string, object>);
                case "dialog:pickFile":
                {
                    using (var dlg = new OpenFileDialog())
                    {
                        dlg.Title = Str(args, "title") ?? "Choisir un fichier";
                        dlg.Filter = "Contrat signé (PDF ou image)|*.pdf;*.jpg;*.jpeg;*.png|Tous les fichiers (*.*)|*.*";
                        string start = Str(args, "dir");
                        if (string.IsNullOrEmpty(start) || !Directory.Exists(start)) start = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
                        dlg.InitialDirectory = Directory.Exists(start) ? start : Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                        return dlg.ShowDialog(this) == DialogResult.OK ? dlg.FileName : null;
                    }
                }
                case "fs:mkdirs":
                {
                    var dirs = args as System.Collections.IEnumerable;
                    if (dirs != null) foreach (object o in dirs) { string d = o as string; if (!string.IsNullOrEmpty(d)) Directory.CreateDirectory(d); }
                    return true;
                }
                case "fs:listPdf":
                {
                    var dirsL = new List<string>();
                    var en = (args is Dictionary<string, object>) ? ((Dictionary<string, object>)args)["dirs"] as System.Collections.IEnumerable : null;
                    if (en != null) foreach (object o in en) { string d = o as string; if (!string.IsNullOrEmpty(d)) dirsL.Add(d); }
                    int depth = 3; object dv; if (args is Dictionary<string, object> && ((Dictionary<string, object>)args).TryGetValue("depth", out dv) && dv != null) depth = Convert.ToInt32(dv);
                    return await Task.Run(() => ListPdf(dirsL, depth));
                }
                case "fs:copyInto": return CopyInto(Str(args, "src"), Str(args, "dir"), Str(args, "fileName"), Str(args, "mode") ?? "keep");
                case "app:shortcut": return CreateShortcuts();
                case "update:check": return await CheckUpdate();
                case "vacances:fetch": return await VacancesFetch();
                case "update:install": return await InstallUpdate(args as Dictionary<string, object>);
                case "app:openUrl": OpenExternal(args as string); return true;
                case "app:mailApp": return Native.MailApp();
                case "app:dossierPP": dossierPP = args as string ?? ""; return true;
                case "app:setTray": resterActif = !(args is bool) || (bool)args; return true;
                case "app:quit": BeginInvoke((Action)Quitter); return true;
                case "app:autostart": return args is bool ? SetAutostart((bool)args) : AutostartActif();
                case "app:pleinEcran": PleinEcran(args is bool && (bool)args); return true;
                case "app:copy": Clipboard.SetText(string.IsNullOrEmpty(args as string) ? " " : (string)args); return true;
                case "lan:status": return lan.Status();
                case "lan:startPairing": return lan.StartPairing();
                case "lan:stopPairing": lan.StopPairing(); return true;
                case "lan:announce": lan.Announce(true); return true;
                case "lan:firewall": return await ReparerPareFeu();
                case "lan:pair":
                {
                    int port;
                    if (!int.TryParse(Str(args, "port"), out port)) port = 47812;
                    return await lan.Pair(Str(args, "addr"), port, Str(args, "pin"));
                }
                case "mobile:startPairing": return mobile.StartPairing();
                case "mobile:stopPairing": mobile.StopPairing(); return true;
                case "mobile:list": return mobile.List();
                case "mobile:remove": mobile.Remove(Str(args, "id")); return true;
                case "bureau:deposer":
                {
                    // Document scanné : sur le Bureau de ce PC (pc vide) ou d'un PC associé
                    string src = Str(args, "src"), nom = Str(args, "nom"), pc = Str(args, "pc");
                    if (string.IsNullOrEmpty(pc))
                    {
                        string f = EcrireSansEcraser(Reception(), nom, File.ReadAllBytes(src));
                        return new Dictionary<string, object> { { "ok", true }, { "path", f }, { "fichier", Path.GetFileName(f) }, { "dossier", DossierDit(f) }, { "pc", Environment.MachineName } };
                    }
                    string payload = json.Serialize(new Dictionary<string, object> { { "nom", nom }, { "data", Convert.ToBase64String(File.ReadAllBytes(src)) }, { "telephone", Str(args, "telephone") } });
                    return json.Deserialize<Dictionary<string, object>>(await lan.EnvoyerFichier(pc, payload));
                }
                case "mobile:reveil": return mobile.Reveiller();
                case "mobile:reliee": return mobile.Reliee();
                case "notifier":
                    // Notification Windows (centre de notifications) ; un clic ouvre l'application
                    tray.ShowBalloonTip(8000, Str(args, "titre") ?? AppName, string.IsNullOrEmpty(Str(args, "texte")) ? " " : Str(args, "texte"), Str(args, "erreur") == "1" ? ToolTipIcon.Warning : ToolTipIcon.Info);
                    return true;
                case "mobile:setPhones": mobile.SetPhones(args as System.Collections.IEnumerable); return true;
                // Passe-plat : fichiers envoyés en flux à un PC associé (posés sur son Bureau)
                case "flux:envoyer":
                {
                    var d = args as Dictionary<string, object>;
                    object g;
                    return await lan.EnvoyerFlux(Str(args, "pc"), Str(args, "chemin"), Str(args, "transfert"), d != null && d.TryGetValue("groupe", out g) ? g as Dictionary<string, object> : null);
                }
                case "fs:lister": return ListerDossier(Str(args, "chemin"));
                case "flux:annuler": lan.AnnulerFlux(Str(args, "transfert")); return true;
                case "dialog:pickFiles":
                {
                    using (var dlg = new OpenFileDialog())
                    {
                        dlg.Title = Str(args, "title") ?? "Choisir les fichiers à envoyer";
                        dlg.Multiselect = true;
                        dlg.Filter = "Tous les fichiers (*.*)|*.*";
                        string start = Str(args, "dir");
                        if (string.IsNullOrEmpty(start) || !Directory.Exists(start)) start = Bureau();
                        if (Directory.Exists(start)) dlg.InitialDirectory = start;
                        if (dlg.ShowDialog(this) != DialogResult.OK) return new List<object>();
                        return dlg.FileNames.Select(f => (object)InfoFichier(f)).ToList();
                    }
                }
                case "fs:infos":
                {
                    var l = new List<object>();
                    var en = args as System.Collections.IEnumerable;
                    if (en != null) foreach (object o in en) { string p = o as string; if (!string.IsNullOrEmpty(p)) l.Add(InfoFichier(p)); }
                    return l;
                }
                case "lan:unpair": lan.Unpair(Str(args, "id")); return true;
                case "lan:sync": return await lan.SyncWith(Str(args, "id"), Str(args, "payload"));
                case "lan:mail":
                    return json.Deserialize<Dictionary<string, object>>(await lan.ConfierMail(Str(args, "id"), json.Serialize(((Dictionary<string, object>)args)["mail"])));
                case "lan:sms":
                    return await lan.DemanderSms(Str(args, "id"), json.Serialize(((Dictionary<string, object>)args)["o"]));
                case "lan:compte":
                {
                    var dc = new Dictionary<string, object>((Dictionary<string, object>)((Dictionary<string, object>)args)["compte"]);
                    dc["mdp"] = LireSecret("smtp") ?? "";
                    return await lan.EnvoyerCompte(Str(args, "id"), json.Serialize(dc));
                }
                case "lan:reply":
                {
                    int req = Convert.ToInt32(((Dictionary<string, object>)args)["req"]);
                    TaskCompletionSource<string> tcs;
                    lock (lanWait) { if (!lanWait.TryGetValue(req, out tcs)) tcs = null; }
                    if (tcs != null)
                    {
                        string err = Str(args, "error");
                        if (!string.IsNullOrEmpty(err)) tcs.TrySetException(new Exception(err)); else tcs.TrySetResult(Str(args, "payload"));
                    }
                    return true;
                }
                default: throw new Exception("Commande inconnue : " + cmd);
            }
        }

        // ---------------- Données ----------------
        string LoadData()
        {
            foreach (string f in new[] { DataFile, DataFile + ".bak" })
            {
                try
                {
                    if (!File.Exists(f)) continue;
                    string s = File.ReadAllText(f, Encoding.UTF8);
                    json.DeserializeObject(s); // vérifie que le fichier est lisible
                    return s;
                }
                catch { /* fichier corrompu : on essaie la sauvegarde */ }
            }
            return null;
        }

        void SaveData(string s)
        {
            SauvegardeJour(false);
            Fichiers.Ecrire(DataFile, s, DataFile + ".bak");
        }

        // ---------------- Sauvegarde journalière tournante ----------------
        // Une fois par jour (au démarrage ou au premier enregistrement), copie complète des données
        // (annuaire, contrats, paramètres, agenda, archives) dans « Sauvegardes\Journalières\AAAA-MM-JJ ».
        // Les 5 dernières sont gardées.
        const int NbSauvegardes = 5;
        readonly object sauvegardeGate = new object();
        string DossierJournalieres { get { return Path.Combine(dataDir, "Sauvegardes", "Journalières"); } }
        static bool NomSauvegardeValide(string n) { DateTime d; return n != null && n.Length == 10 && DateTime.TryParseExact(n, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out d); }

        void CopierDonnees(string dest)
        {
            Directory.CreateDirectory(dest);
            foreach (string f in new[] { DataFile, AgendaFile })
                if (File.Exists(f)) File.Copy(f, Path.Combine(dest, Path.GetFileName(f)), true);
            if (Directory.Exists(DossierArchives))
            {
                string da = Path.Combine(dest, "Archives");
                foreach (string f in Directory.GetFiles(DossierArchives, "*.json")) { Directory.CreateDirectory(da); File.Copy(f, Path.Combine(da, Path.GetFileName(f)), true); }
            }
        }

        bool SauvegardeJour(bool forcer)
        {
            lock (sauvegardeGate)
            {
                try
                {
                    if (!File.Exists(DataFile) && !File.Exists(AgendaFile)) return false;
                    string jour = Path.Combine(DossierJournalieres, DateTime.Now.ToString("yyyy-MM-dd"));
                    if (Directory.Exists(jour) && !forcer) return false;
                    string tmp = jour + ".tmp";
                    if (Directory.Exists(tmp)) Directory.Delete(tmp, true);
                    CopierDonnees(tmp);
                    if (Directory.Exists(jour)) Directory.Delete(jour, true);
                    Directory.Move(tmp, jour);
                    foreach (var old in new DirectoryInfo(DossierJournalieres).GetDirectories().Where(x => NomSauvegardeValide(x.Name)).OrderByDescending(x => x.Name).Skip(NbSauvegardes))
                    {
                        try { old.Delete(true); } catch { }
                    }
                    return true;
                }
                catch { return false; }
            }
        }

        object ListeSauvegardes()
        {
            var l = new List<object>();
            if (Directory.Exists(DossierJournalieres))
                foreach (var d in new DirectoryInfo(DossierJournalieres).GetDirectories().Where(x => NomSauvegardeValide(x.Name)).OrderByDescending(x => x.Name))
                {
                    long taille = 0;
                    foreach (var f in d.GetFiles("*", SearchOption.AllDirectories)) taille += f.Length;
                    l.Add(new Dictionary<string, object> { { "nom", d.Name }, { "le", d.LastWriteTime.ToString("yyyy-MM-ddTHH:mm:ss") }, { "taille", taille } });
                }
            return new Dictionary<string, object> { { "dossier", DossierJournalieres }, { "garder", NbSauvegardes }, { "liste", l } };
        }

        // Remet en place une sauvegarde journalière (l'état actuel est d'abord copié dans « avant restauration … »)
        bool RestaurerSauvegarde(string nom)
        {
            if (!NomSauvegardeValide(nom)) throw new Exception("Sauvegarde inconnue.");
            string src = Path.Combine(DossierJournalieres, nom);
            if (!Directory.Exists(src)) throw new Exception("Sauvegarde introuvable.");
            lock (sauvegardeGate) lock (agendaGate)
            {
                CopierDonnees(Path.Combine(dataDir, "Sauvegardes", "avant restauration " + DateTime.Now.ToString("yyyy-MM-dd HH'h'mm'm'ss")));
                foreach (string f in new[] { DataFile, AgendaFile })
                {
                    string s = Path.Combine(src, Path.GetFileName(f));
                    if (File.Exists(s)) { json.DeserializeObject(File.ReadAllText(s, Encoding.UTF8)); File.Copy(s, f, true); }
                }
                string sa = Path.Combine(src, "Archives");
                if (Directory.Exists(sa)) { Directory.CreateDirectory(DossierArchives); foreach (string f in Directory.GetFiles(sa, "*.json")) File.Copy(f, Path.Combine(DossierArchives, Path.GetFileName(f)), true); }
            }
            return true;
        }

        string LoadAgenda()
        {
            foreach (string f in new[] { AgendaFile, AgendaFile + ".bak" })
            {
                try
                {
                    if (!File.Exists(f)) continue;
                    string s = File.ReadAllText(f, Encoding.UTF8);
                    json.DeserializeObject(s);
                    return s;
                }
                catch { }
            }
            return null;
        }

        readonly List<DateTime> pannes = new List<DateTime>();
        // Enregistrement de l'agenda (la sauvegarde journalière est faite avant le premier enregistrement du jour)
        void SaveAgenda(string s)
        {
            SauvegardeJour(false);
            lock (agendaGate)
            {
                Fichiers.Ecrire(AgendaFile, s, AgendaFile + ".bak");
            }
        }

        // Archives annuelles de l'agenda (rendez-vous et messages de plus d'un an) : « Archives\agenda-archive-AAAA.json »,
        // hors du fichier de l'agenda pour qu'il reste léger. Fusion par identifiant (archiver deux fois est sans effet).
        string DossierArchives { get { return Path.Combine(dataDir, "Archives"); } }
        static bool AnneeValide(string an) { int a; return an != null && an.Length == 4 && int.TryParse(an, out a) && a > 1990 && a < 2200; }
        int ArchiverAgenda(string annee, string jsonListes)
        {
            if (!AnneeValide(annee)) throw new Exception("Année invalide.");
            var neuf = json.DeserializeObject(jsonListes) as Dictionary<string, object>;
            if (neuf == null) throw new Exception("Archive invalide.");
            lock (agendaGate)
            {
                Directory.CreateDirectory(DossierArchives);
                string f = Path.Combine(DossierArchives, "agenda-archive-" + annee + ".json");
                Dictionary<string, object> ancien = null;
                try { if (File.Exists(f)) ancien = json.DeserializeObject(File.ReadAllText(f, Encoding.UTF8)) as Dictionary<string, object>; } catch { }
                if (ancien == null) ancien = new Dictionary<string, object>();
                int n = 0;
                var res = new Dictionary<string, object> { { "format", "lbk-agenda-archive" }, { "annee", annee } };
                foreach (string cle in new[] { "rdv", "messages" })
                {
                    var parId = new Dictionary<string, object>();
                    var ordre = new List<string>();
                    foreach (var src in new[] { ancien, neuf })
                    {
                        object v;
                        if (!src.TryGetValue(cle, out v) || !(v is object[])) continue;
                        foreach (object o in (object[])v)
                        {
                            var d = o as Dictionary<string, object>;
                            if (d == null || !d.ContainsKey("id")) continue;
                            string id = Convert.ToString(d["id"]);
                            if (!parId.ContainsKey(id)) ordre.Add(id); else if (src == neuf) n--;
                            if (src == neuf) n++;
                            parId[id] = d;
                        }
                    }
                    res[cle] = ordre.Select(id => parId[id]).ToArray();
                }
                Fichiers.Ecrire(f, json.Serialize(res), f + ".bak");
                return n;
            }
        }
        string LireArchive(string annee)
        {
            if (!AnneeValide(annee)) return null;
            string f = Path.Combine(DossierArchives, "agenda-archive-" + annee + ".json");
            try { return File.Exists(f) ? File.ReadAllText(f, Encoding.UTF8) : null; } catch { return null; }
        }
        string[] ListeArchives()
        {
            try
            {
                if (!Directory.Exists(DossierArchives)) return new string[0];
                return Directory.GetFiles(DossierArchives, "agenda-archive-????.json").Select(x => Path.GetFileNameWithoutExtension(x).Substring(15)).OrderBy(x => x).ToArray();
            }
            catch { return new string[0]; }
        }

        // Fichier texte à importer (CSV…) : UTF-8 (avec ou sans BOM), UTF-16, sinon Windows-1252 (Excel français)
        static Dictionary<string, object> LireTexte(string chemin)
        {
            if (string.IsNullOrEmpty(chemin) || !File.Exists(chemin)) throw new Exception("Fichier introuvable : " + chemin);
            var b = File.ReadAllBytes(chemin);
            if (b.Length > 300L * 1024 * 1024) throw new Exception("Fichier trop volumineux.");
            string texte, enc;
            if (b.Length >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF) { texte = Encoding.UTF8.GetString(b, 3, b.Length - 3); enc = "UTF-8"; }
            else if (b.Length >= 2 && b[0] == 0xFF && b[1] == 0xFE) { texte = Encoding.Unicode.GetString(b, 2, b.Length - 2); enc = "UTF-16"; }
            else if (b.Length >= 2 && b[0] == 0xFE && b[1] == 0xFF) { texte = Encoding.BigEndianUnicode.GetString(b, 2, b.Length - 2); enc = "UTF-16"; }
            else
            {
                try { texte = new UTF8Encoding(false, true).GetString(b); enc = "UTF-8"; }
                catch (DecoderFallbackException) { texte = Encoding.GetEncoding(1252).GetString(b); enc = "Windows-1252"; }
            }
            return new Dictionary<string, object> { { "texte", texte }, { "encodage", enc }, { "nom", Path.GetFileName(chemin) }, { "taille", (long)b.Length } };
        }

        // Tailscale (réseau privé chiffré pour joindre ce PC depuis un téléphone hors du cabinet)
        static Dictionary<string, object> TailscaleEtat()
        {
            var r = new Dictionary<string, object> { { "installe", false }, { "connecte", false }, { "ip", "" }, { "nom", "" }, { "etat", "" } };
            string exe = null;
            foreach (string d in new[] { Environment.GetEnvironmentVariable("ProgramFiles"), Environment.GetEnvironmentVariable("ProgramW6432"), Environment.GetEnvironmentVariable("ProgramFiles(x86)") })
            {
                if (string.IsNullOrEmpty(d)) continue;
                string f = Path.Combine(d, "Tailscale", "tailscale.exe");
                if (File.Exists(f)) { exe = f; break; }
            }
            // Adresse Tailscale : 100.64.0.0/10 sur une carte réseau active
            foreach (string a in MobileServer.Adresses())
            {
                var p = a.Split('.');
                int o2;
                if (p.Length == 4 && p[0] == "100" && int.TryParse(p[1], out o2) && o2 >= 64 && o2 <= 127) { r["ip"] = a; r["connecte"] = true; break; }
            }
            if (exe == null) { r["installe"] = (string)r["ip"] != ""; return r; }
            r["installe"] = true;
            try
            {
                var psi = new ProcessStartInfo(exe, "status --json") { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true, StandardOutputEncoding = Encoding.UTF8 };
                using (var pr = Process.Start(psi))
                {
                    var lecture = pr.StandardOutput.ReadToEndAsync();
                    if (!pr.WaitForExit(5000)) { try { pr.Kill(); } catch { } return r; }
                    var st = new JavaScriptSerializer().DeserializeObject(lecture.Result) as Dictionary<string, object>;
                    if (st == null) return r;
                    object v;
                    if (st.TryGetValue("BackendState", out v) && v != null) { r["etat"] = v.ToString(); r["connecte"] = v.ToString() == "Running"; }
                    if (st.TryGetValue("Self", out v) && v is Dictionary<string, object>)
                    {
                        var self = (Dictionary<string, object>)v;
                        object n, ips;
                        if (self.TryGetValue("DNSName", out n) && n != null) r["nom"] = n.ToString().TrimEnd('.');
                        if (self.TryGetValue("TailscaleIPs", out ips) && ips is object[])
                            foreach (object ip in (object[])ips) if (ip != null && ip.ToString().Contains(".")) { r["ip"] = ip.ToString(); break; }
                    }
                }
            }
            catch { }
            return r;
        }

        // Serveur des téléphones 24 h/24 : empêche la mise en veille automatique de ce PC (l'écran peut s'éteindre)
        [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);
        // Secrets (mot de passe SMTP) : chiffrés par Windows pour l'utilisateur courant, jamais renvoyés à l'interface
        string SecretFile(string nom)
        {
            string n = new string((nom ?? "").Where(char.IsLetterOrDigit).ToArray());
            if (n.Length == 0) throw new Exception("Nom de secret invalide.");
            return Path.Combine(dataDir, "secret-" + n + ".bin");
        }
        void EcrireSecret(string nom, string valeur)
        {
            string fs = SecretFile(nom);
            if (string.IsNullOrEmpty(valeur)) { if (File.Exists(fs)) File.Delete(fs); return; }
            byte[] b = System.Security.Cryptography.ProtectedData.Protect(Encoding.UTF8.GetBytes(valeur), Encoding.UTF8.GetBytes("LBK-secret"), System.Security.Cryptography.DataProtectionScope.CurrentUser);
            File.WriteAllBytes(fs, b);
        }
        string LireSecret(string nom)
        {
            try
            {
                string fs = SecretFile(nom);
                if (!File.Exists(fs)) return null;
                byte[] b = System.Security.Cryptography.ProtectedData.Unprotect(File.ReadAllBytes(fs), Encoding.UTF8.GetBytes("LBK-secret"), System.Security.Cryptography.DataProtectionScope.CurrentUser);
                return Encoding.UTF8.GetString(b);
            }
            catch { return null; }
        }

        // Envoi par l'API d'un service : Brevo, Resend ou Mailjet (clé dans le secret « smtp » ; Mailjet : clé publique dans « user »)
        Dictionary<string, object> EnvoyerMailApi(Dictionary<string, object> a)
        {
            string service = Str(a, "service"), from = Str(a, "from"), nom = Str(a, "fromNom") ?? "", to = Str(a, "to"), sujet = Str(a, "sujet") ?? "", texte = Str(a, "corps") ?? "", cle = LireSecret("smtp");
            if (string.IsNullOrEmpty(cle)) throw new Exception("Clé API non enregistrée.");
            string url; object corps;
            if (service == "brevo")
            {
                url = "https://api.brevo.com/v3/smtp/email";
                var de = new Dictionary<string, object> { { "email", from } };
                if (nom != "") de["name"] = nom.Length > 70 ? nom.Substring(0, 70) : nom;
                corps = new Dictionary<string, object> { { "sender", de }, { "to", new[] { new Dictionary<string, object> { { "email", to } } } }, { "subject", sujet }, { "textContent", texte } };
            }
            else if (service == "resend")
            {
                url = "https://api.resend.com/emails";
                string n = nom.Replace("\"", "").Replace("<", "").Replace(">", "");
                corps = new Dictionary<string, object> { { "from", n == "" ? from : "\"" + n + "\" <" + from + ">" }, { "to", new[] { to } }, { "subject", sujet }, { "text", texte } };
            }
            else if (service == "mailjet")
            {
                url = "https://api.mailjet.com/v3.1/send";
                var de = new Dictionary<string, object> { { "Email", from } };
                if (nom != "") de["Name"] = nom;
                corps = new Dictionary<string, object> { { "Messages", new[] { new Dictionary<string, object> { { "From", de }, { "To", new[] { new Dictionary<string, object> { { "Email", to } } } }, { "Subject", sujet }, { "TextPart", texte } } } } };
            }
            else throw new Exception("Service d'envoi inconnu : " + service);
            string essai = Environment.GetEnvironmentVariable("LBK_DATA_DIR") != null ? Environment.GetEnvironmentVariable("LBK_MAIL_API") : null; // tests
            if (!string.IsNullOrEmpty(essai)) url = essai + new Uri(url).AbsolutePath;
            byte[] b = Encoding.UTF8.GetBytes(json.Serialize(corps));
            string reference = Guid.NewGuid().ToString("N");
            try { ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; } catch { }
            for (int i = 0; ; i++)
            {
                int code = 0; string rep = "";
                try
                {
                    var r = (HttpWebRequest)WebRequest.Create(url);
                    r.Method = "POST"; r.Timeout = 30000; r.ReadWriteTimeout = 30000; r.AllowAutoRedirect = false; r.ServicePoint.Expect100Continue = false;
                    r.ContentType = "application/json"; r.Accept = "application/json"; r.UserAgent = "LesBauxKines/" + AppVersion.Value;
                    if (service == "brevo") r.Headers["api-key"] = cle;
                    else if (service == "resend") { r.Headers["Authorization"] = "Bearer " + cle; r.Headers["Idempotency-Key"] = reference; }
                    else r.Headers["Authorization"] = "Basic " + Convert.ToBase64String(Encoding.UTF8.GetBytes((Str(a, "user") ?? "") + ":" + cle));
                    r.ContentLength = b.Length;
                    using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length);
                    using (var x = (HttpWebResponse)r.GetResponse()) { code = (int)x.StatusCode; rep = LireReponse(x); }
                }
                catch (WebException e)
                {
                    var x = e.Response as HttpWebResponse;
                    if (x == null) throw;
                    using (x) { code = (int)x.StatusCode; rep = LireReponse(x); }
                }
                // Trop de demandes à la fois : rien n'est parti, nouvel essai un peu plus tard
                if (code == 429 && i < 3) { Thread.Sleep(1200 * (i + 1)); continue; }
                string err = ErreurMailApi(rep);
                if (code >= 200 && code < 300 && err == "") return new Dictionary<string, object> { { "ok", true } };
                string quoi = code == 401 ? "clé API refusée" : code == 402 ? "crédit épuisé" : code == 429 ? "limite d'envoi atteinte" : code >= 200 && code < 300 ? "envoi refusé" : "erreur " + code;
                return new Dictionary<string, object> { { "ok", false }, { "error", char.ToUpper(service[0]) + service.Substring(1) + " : " + quoi + (err == "" ? "" : " (" + err + ")") } };
            }
        }
        static string LireReponse(HttpWebResponse x)
        {
            using (var s = x.GetResponseStream())
            using (var l = new StreamReader(s, Encoding.UTF8)) return l.ReadToEnd();
        }
        // Message d'erreur des trois services ; "" si la réponse n'en contient pas
        string ErreurMailApi(string rep)
        {
            try
            {
                var d = json.DeserializeObject(rep) as Dictionary<string, object>;
                if (d == null) return "";
                object o;
                if (d.TryGetValue("Messages", out o) && o is object[])
                    foreach (var m in ((object[])o).OfType<Dictionary<string, object>>())
                    {
                        object l;
                        if (m.TryGetValue("Errors", out l) && l is object[])
                            foreach (var e in ((object[])l).OfType<Dictionary<string, object>>()) return Str(e, "ErrorMessage") ?? "erreur";
                        if (Str(m, "Status") == "error") return "erreur";
                    }
                return Str(d, "ErrorMessage") ?? Str(d, "message") ?? "";
            }
            catch { return ""; }
        }

        // Envoi d'un e-mail (rappels de rendez-vous) par le serveur SMTP du cabinet
        Dictionary<string, object> EnvoyerMail(Dictionary<string, object> a)
        {
            try
            {
                if (a == null) throw new Exception("Paramètres manquants.");
                string host = Str(a, "host"), from = Str(a, "from"), to = Str(a, "to");
                if (string.IsNullOrEmpty(host) || string.IsNullOrEmpty(from) || string.IsNullOrEmpty(to)) throw new Exception("Serveur, expéditeur ou destinataire manquant.");
                if (!string.IsNullOrEmpty(Str(a, "service"))) return EnvoyerMailApi(a);
                int port = 587; object pv; if (a.TryGetValue("port", out pv) && pv != null) port = Convert.ToInt32(pv);
                bool ssl = true; object sv; if (a.TryGetValue("ssl", out sv) && sv is bool) ssl = (bool)sv;
                try { ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; } catch { }
                using (var smtp = new System.Net.Mail.SmtpClient(host, port))
                using (var msg = new System.Net.Mail.MailMessage())
                {
                    smtp.EnableSsl = ssl;
                    smtp.Timeout = 30000;
                    smtp.DeliveryMethod = System.Net.Mail.SmtpDeliveryMethod.Network;
                    string user = Str(a, "user");
                    if (!string.IsNullOrEmpty(user)) { smtp.UseDefaultCredentials = false; smtp.Credentials = new NetworkCredential(user, LireSecret("smtp") ?? ""); }
                    msg.From = new System.Net.Mail.MailAddress(from, Str(a, "fromNom") ?? "", Encoding.UTF8);
                    msg.To.Add(to);
                    msg.Subject = Str(a, "sujet") ?? "";
                    msg.SubjectEncoding = Encoding.UTF8;
                    msg.Body = Str(a, "corps") ?? "";
                    msg.BodyEncoding = Encoding.UTF8;
                    msg.IsBodyHtml = false;
                    smtp.Send(msg);
                }
                return new Dictionary<string, object> { { "ok", true } };
            }
            catch (Exception e)
            {
                string m = e.Message;
                if (e.InnerException != null && e.InnerException.Message != m) m += " (" + e.InnerException.Message + ")";
                return new Dictionary<string, object> { { "ok", false }, { "error", m } };
            }
        }

        // Notification d'un téléphone (Web Push) : corps déjà chiffré par l'interface, services de notifications connus seulement
        // Calendrier partagé (iCal), en lecture seule
        static Dictionary<string, object> LireIcal(string url)
        {
            Uri u;
            url = System.Text.RegularExpressions.Regex.Replace((url ?? "").Trim(), "^webcals?://", "https://", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (!Uri.TryCreate(url, UriKind.Absolute, out u)) throw new Exception("Lien invalide.");
            bool essai = Environment.GetEnvironmentVariable("LBK_DATA_DIR") != null && u.Host == "127.0.0.1";
            if (u.Scheme != "https" && !essai) throw new Exception("Le lien doit commencer par https:// ou webcal://.");
            try
            {
                ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
                var r = (HttpWebRequest)WebRequest.Create(u);
                r.Timeout = 30000; r.ReadWriteTimeout = 30000; r.UserAgent = "LesBauxKines"; r.Accept = "text/calendar, */*";
                r.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
                using (var rep = (HttpWebResponse)r.GetResponse())
                using (var s = rep.GetResponseStream())
                using (var m = new MemoryStream())
                {
                    if (rep.ResponseUri.Scheme != "https" && !essai) throw new Exception("Ce lien renvoie vers une adresse non sécurisée.");
                    var b = new byte[65536]; int n;
                    while ((n = s.Read(b, 0, b.Length)) > 0) { m.Write(b, 0, n); if (m.Length > 30L * 1024 * 1024) throw new Exception("Calendrier trop volumineux."); }
                    string t = Encoding.UTF8.GetString(m.ToArray()).TrimStart('\uFEFF');
                    if (t.IndexOf("BEGIN:VCALENDAR", StringComparison.OrdinalIgnoreCase) < 0) throw new Exception("Ce lien ne donne pas un calendrier iCal.");
                    return new Dictionary<string, object> { { "texte", t } };
                }
            }
            catch (WebException e)
            {
                var rep = e.Response as HttpWebResponse;
                if (rep == null) throw new Exception("Calendrier injoignable (Internet ?).");
                int code = (int)rep.StatusCode; rep.Close();
                throw new Exception(code == 404 || code == 410 ? "Calendrier introuvable : lien changé ou supprimé." : code == 401 || code == 403 ? "Accès refusé par le calendrier." : "Le calendrier a répondu par une erreur (" + code + ").");
            }
        }

        static Dictionary<string, object> EnvoyerPush(string url, string corps, string autorisation)
        {
            Uri u;
            if (!Uri.TryCreate(url, UriKind.Absolute, out u)) throw new Exception("Adresse de notification invalide.");
            string h = u.Host.ToLowerInvariant(), essai = Environment.GetEnvironmentVariable("LBK_PUSH_TEST");
            bool connu = u.Scheme == "https" && u.IsDefaultPort && (h == "fcm.googleapis.com" || h == "updates.push.services.mozilla.com" || h.EndsWith(".push.apple.com") || h.EndsWith(".notify.windows.com"));
            if (!connu && (string.IsNullOrEmpty(essai) || u.GetLeftPart(UriPartial.Authority) != essai)) throw new Exception("Service de notifications inconnu : " + h);
            byte[] b = Convert.FromBase64String(corps ?? "");
            int code = 0;
            try
            {
                ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
                var r = (HttpWebRequest)WebRequest.Create(u);
                r.Method = "POST"; r.Timeout = 20000; r.AllowAutoRedirect = false; r.ServicePoint.Expect100Continue = false;
                r.ContentType = "application/octet-stream";
                r.Headers["TTL"] = "14400"; r.Headers["Urgency"] = "high"; r.Headers["Content-Encoding"] = "aes128gcm"; r.Headers["Authorization"] = autorisation;
                r.ContentLength = b.Length;
                using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length);
                using (var rep = (HttpWebResponse)r.GetResponse()) code = (int)rep.StatusCode;
            }
            catch (WebException e) { var rep = e.Response as HttpWebResponse; if (rep != null) { code = (int)rep.StatusCode; rep.Close(); } }
            return new Dictionary<string, object> { { "code", code } };
        }

        static void GarderEveille(bool actif)
        {
            const uint ES_CONTINUOUS = 0x80000000, ES_SYSTEM_REQUIRED = 0x00000001;
            try { SetThreadExecutionState(actif ? ES_CONTINUOUS | ES_SYSTEM_REQUIRED : ES_CONTINUOUS); } catch { }
        }

        const string SyncFileName = "les-baux-kines-partage.json";

        static T Retry<T>(Func<T> f)
        {
            for (int i = 0; ; i++)
            {
                try { return f(); }
                catch (IOException) { if (i >= 4) throw; Thread.Sleep(250 * (i + 1)); }
            }
        }

        string SyncRead(string dir)
        {
            if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir))
                throw new Exception("Dossier de synchronisation inaccessible : " + dir + " (l'autre PC est-il allumé et le partage accessible ?)");
            string file = Path.Combine(dir, SyncFileName);
            if (!File.Exists(file)) return null;
            return Retry(() => {
                using (var fs = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var rd = new StreamReader(fs, Encoding.UTF8))
                    return rd.ReadToEnd();
            });
        }

        void SyncWrite(string dir, string content)
        {
            if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir))
                throw new Exception("Dossier de synchronisation inaccessible : " + dir);
            string file = Path.Combine(dir, SyncFileName);
            string tmp = file + "." + Environment.MachineName + ".tmp";
            File.WriteAllText(tmp, content, utf8);
            Retry(() => {
                if (File.Exists(file)) File.Copy(file, file + ".bak", true);
                File.Copy(tmp, file, true);
                return true;
            });
            try { File.Delete(tmp); } catch { }
        }

        string ExportData(string s)
        {
            using (var dlg = new SaveFileDialog())
            {
                dlg.Title = "Exporter l'annuaire et l'historique";
                dlg.Filter = "Sauvegarde JSON (*.json)|*.json";
                dlg.InitialDirectory = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                dlg.FileName = "Les Baux Kines - sauvegarde " + DateTime.Now.ToString("yyyy-MM-dd") + ".json";
                if (dlg.ShowDialog(this) != DialogResult.OK) return null;
                File.WriteAllText(dlg.FileName, s, utf8);
                return dlg.FileName;
            }
        }

        string ImportData()
        {
            using (var dlg = new OpenFileDialog())
            {
                dlg.Title = "Restaurer une sauvegarde";
                dlg.Filter = "Sauvegarde JSON (*.json)|*.json";
                if (dlg.ShowDialog(this) != DialogResult.OK) return null;
                return File.ReadAllText(dlg.FileName, Encoding.UTF8);
            }
        }

        // Liste des PDF de plusieurs dossiers et de leurs sous-dossiers (profondeur limitée), pour retrouver un contrat déplacé ou renommé
        static object ListPdf(List<string> dirs, int depth)
        {
            var res = new List<object>();
            var vus = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            Action<string, int> parcourir = null;
            parcourir = (dir, niv) =>
            {
                if (res.Count >= 5000 || !vus.Add(dir)) return;
                try
                {
                    foreach (string fi in Directory.GetFiles(dir, "*.pdf"))
                    {
                        if (res.Count >= 5000) return;
                        try
                        {
                            var info = new FileInfo(fi);
                            res.Add(new Dictionary<string, object> { { "path", fi }, { "name", info.Name }, { "dir", dir }, { "mtime", info.LastWriteTime.ToString("yyyy-MM-dd HH:mm") }, { "size", info.Length } });
                        }
                        catch { }
                    }
                    if (niv < depth)
                        foreach (string sd in Directory.GetDirectories(dir))
                        {
                            try { if ((new DirectoryInfo(sd).Attributes & (FileAttributes.Hidden | FileAttributes.System | FileAttributes.ReparsePoint)) != 0) continue; } catch { continue; }
                            parcourir(sd, niv + 1);
                        }
                }
                catch { }
            };
            foreach (string d in dirs) if (Directory.Exists(d)) parcourir(d, 0);
            return res;
        }

        // Copie d'un fichier (contrat signé) dans un dossier ; « keep » : ajoute (2), (3)… si le nom existe déjà
        object CopyInto(string src, string dir, string fileName, string mode)
        {
            if (string.IsNullOrEmpty(src) || !File.Exists(src)) return new Dictionary<string, object> { { "ok", false }, { "error", "Fichier introuvable : " + src } };
            try
            {
                Directory.CreateDirectory(dir);
                string target = Path.Combine(dir, fileName);
                if (string.Equals(Path.GetFullPath(src), Path.GetFullPath(target), StringComparison.OrdinalIgnoreCase))
                    return new Dictionary<string, object> { { "ok", true }, { "path", target } };
                if (File.Exists(target) && mode == "keep")
                {
                    string b = Path.GetFileNameWithoutExtension(fileName), ext = Path.GetExtension(fileName);
                    int i = 2;
                    while (File.Exists(Path.Combine(dir, b + " (" + i + ")" + ext))) i++;
                    target = Path.Combine(dir, b + " (" + i + ")" + ext);
                }
                File.Copy(src, target, true);
                return new Dictionary<string, object> { { "ok", true }, { "path", target } };
            }
            catch (IOException) { return new Dictionary<string, object> { { "ok", false }, { "error", "Le fichier est ouvert dans un autre programme. Fermez-le puis réessayez." } }; }
            catch (UnauthorizedAccessException) { return new Dictionary<string, object> { { "ok", false }, { "error", "Impossible d'écrire dans ce dossier (droits insuffisants)." } }; }
        }

        // ---------------- PDF ----------------
        static readonly string DossierPdfTemp = Path.Combine(Path.GetTempPath(), "Les Baux Kinés PDF");
        static void ViderPdfTemp(int minutes)
        {
            try
            {
                if (!Directory.Exists(DossierPdfTemp)) return;
                foreach (string f in Directory.GetFiles(DossierPdfTemp, "*.pdf"))
                    try { if ((DateTime.UtcNow - File.GetLastWriteTimeUtc(f)).TotalMinutes >= minutes) File.Delete(f); } catch { } // encore ouvert : la prochaine fois
            }
            catch { }
        }

        async Task<object> GeneratePdf(Dictionary<string, object> a)
        {
            await pdfLock.WaitAsync();
            string tmpHtml = Path.Combine(Path.GetTempPath(), "lbk-contrat-" + Guid.NewGuid().ToString("N") + ".html");
            try
            {
                string dir = Str(a, "dir"), fileName = Str(a, "fileName"), footer = Str(a, "footer") ?? "", mode = Str(a, "mode") ?? "replace";
                bool open = !(a.ContainsKey("open") && a["open"] is bool && !(bool)a["open"]);
                // PDF à imprimer ou à consulter : dossier temporaire, vidé des précédents
                if (a.ContainsKey("temp") && a["temp"] is bool && (bool)a["temp"]) { dir = DossierPdfTemp; ViderPdfTemp(10); }
                Directory.CreateDirectory(dir);
                string target = Path.Combine(dir, fileName);
                if (File.Exists(target) && mode == "keep")
                {
                    string b = Path.GetFileNameWithoutExtension(fileName);
                    int i = 2;
                    while (File.Exists(Path.Combine(dir, b + " (" + i + ").pdf"))) i++;
                    target = Path.Combine(dir, b + " (" + i + ").pdf");
                }

                File.WriteAllText(tmpHtml, Str(a, "html"), utf8);
                var tcs = new TaskCompletionSource<bool>();
                EventHandler<CoreWebView2NavigationCompletedEventArgs> done = null;
                done = (s, e) => { pdfWeb.CoreWebView2.NavigationCompleted -= done; tcs.TrySetResult(e.IsSuccess); };
                pdfWeb.CoreWebView2.NavigationCompleted += done;
                pdfWeb.CoreWebView2.Navigate(new Uri(tmpHtml).AbsoluteUri);
                if (!await tcs.Task) throw new Exception("Le contrat n'a pas pu être mis en page.");

                string safeFooter = footer.Replace("<", "").Replace(">", "").Replace("&", "et");
                // Paraphes (contrats) : initiales du remplacé sur chaque page, case vide pour le remplaçant
                string paraphe = (Str(a, "paraphe") ?? "").Replace("<", "").Replace(">", "").Replace("&", "").Trim();
                if (paraphe.Length > 8) paraphe = paraphe.Substring(0, 8);
                // Case : initiales (ou vide, à parapher à la main) au-dessus d'un trait, légende dessous
                Func<string, string, string> caseParaphe = (txt, leg) =>
                    "<span style=\"display:inline-flex;flex-direction:column;align-items:center;min-width:44px\">" +
                    "<span style=\"display:block;width:100%;height:18px;line-height:18px;text-align:center;border-bottom:0.5px solid #999;font-family:'Segoe Script','Brush Script MT',cursive;font-size:11px;color:#14213d;overflow:visible\">" + txt + "</span>" +
                    "<span style=\"font-size:6px;color:#999;margin-top:1px\">" + leg + "</span></span>";
                string parapheHtml = paraphe.Length == 0 ? "" :
                    "<span style=\"display:flex;align-items:center;gap:8px\"><span>Paraphes :</span>" +
                    caseParaphe(paraphe, "remplacé") + caseParaphe("", "remplaçant") + "</span>";
                // « compact » (planning) : marges réduites ; « landscape » : A4 à l'italienne
                bool landscape = a.ContainsKey("landscape") && a["landscape"] is bool && (bool)a["landscape"];
                bool compact = a.ContainsKey("compact") && a["compact"] is bool && (bool)a["compact"];
                double side = compact ? 0.4 : 0.75;
                var p = new Dictionary<string, object> {
                    { "landscape", landscape }, { "printBackground", true }, { "displayHeaderFooter", true },
                    { "paperWidth", 8.27 }, { "paperHeight", 11.69 },
                    { "marginTop", compact ? 0.4 : 0.55 }, { "marginBottom", compact ? 0.5 : 0.75 }, { "marginLeft", side }, { "marginRight", side },
                    { "headerTemplate", "<div></div>" },
                    { "footerTemplate",
                        "<div style=\"width:100%;font-family:Arial,sans-serif;font-size:7.5px;color:#666;padding:0 " + (compact ? "0.4in" : "0.75in") + ";display:flex;justify-content:space-between;align-items:flex-end;gap:12px\">" +
                        "<span>" + safeFooter + "</span>" + parapheHtml + "<span>Page <span class=\"pageNumber\"></span> / <span class=\"totalPages\"></span></span></div>" },
                };
                string res = await pdfWeb.CoreWebView2.CallDevToolsProtocolMethodAsync("Page.printToPDF", json.Serialize(p));
                var r = json.Deserialize<Dictionary<string, object>>(res);
                byte[] pdf = Convert.FromBase64String((string)r["data"]);
                try { File.WriteAllBytes(target, pdf); }
                catch (IOException)
                {
                    return new Dictionary<string, object> { { "ok", false }, { "error", "Le fichier est ouvert dans un autre programme (lecteur PDF ?). Fermez-le puis réessayez." } };
                }
                catch (UnauthorizedAccessException)
                {
                    return new Dictionary<string, object> { { "ok", false }, { "error", "Impossible d'écrire dans ce dossier (droits insuffisants)." } };
                }
                // Copies (dossier doublon des Paramètres) : un échec n'annule pas le contrat principal
                var copies = new List<object>();
                var copyErrors = new List<object>();
                var copyDirs = a.ContainsKey("copies") ? a["copies"] as System.Collections.IEnumerable : null;
                if (copyDirs != null)
                {
                    foreach (object o in copyDirs)
                    {
                        string cd = o as string;
                        if (string.IsNullOrEmpty(cd)) continue;
                        try
                        {
                            Directory.CreateDirectory(cd);
                            string cp = Path.Combine(cd, Path.GetFileName(target));
                            if (!string.Equals(Path.GetFullPath(cp), Path.GetFullPath(target), StringComparison.OrdinalIgnoreCase))
                                File.WriteAllBytes(cp, pdf);
                            copies.Add(cp);
                        }
                        catch (Exception ex) { copyErrors.Add(cd + " : " + ex.Message); }
                    }
                }
                if (open) Process.Start(new ProcessStartInfo(target) { UseShellExecute = true });
                return new Dictionary<string, object> { { "ok", true }, { "path", target }, { "copies", copies }, { "copyErrors", copyErrors } };
            }
            finally
            {
                try { File.Delete(tmpHtml); } catch { }
                pdfLock.Release();
            }
        }

        // ---------------- Raccourcis Bureau / menu Démarrer ----------------
        object CreateShortcuts()
        {
            string exe = Application.ExecutablePath;
            var places = new[] {
                Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                Environment.GetFolderPath(Environment.SpecialFolder.Programs),
            };
            Type t = Type.GetTypeFromProgID("WScript.Shell");
            object shell = Activator.CreateInstance(t);
            try
            {
                foreach (string dir in places)
                {
                    object lnk = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { Path.Combine(dir, AppName + ".lnk") });
                    Type lt = lnk.GetType();
                    lt.InvokeMember("TargetPath", BindingFlags.SetProperty, null, lnk, new object[] { exe });
                    lt.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, lnk, new object[] { appDir });
                    lt.InvokeMember("IconLocation", BindingFlags.SetProperty, null, lnk, new object[] { exe + ",0" });
                    lt.InvokeMember("Description", BindingFlags.SetProperty, null, lnk, new object[] { "Contrats de remplacement" });
                    lt.InvokeMember("Save", BindingFlags.InvokeMethod, null, lnk, null);
                    Marshal.ReleaseComObject(lnk);
                }
            }
            finally { Marshal.ReleaseComObject(shell); }
            return true;
        }

        // ---------------- Vacances scolaires (open data de l'Éducation nationale, académie de Montpellier = zone C) ----------------

        // Pare-feu Windows : supprime les règles (souvent « Bloquer ») créées pour l'appli, puis autorise
        // l'appli et les ports de la synchro sur tous les profils réseau. Demande l'accord administrateur (UAC).
        static async Task<object> ReparerPareFeu()
        {
            string exe = Application.ExecutablePath.Replace("'", "''");
            string ps =
                "$ErrorActionPreference='Stop';" +
                "$exe='" + exe + "';" +
                "try { Get-NetFirewallRule -DisplayName 'Les Baux Kin*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule } catch { };" +
                "try { Get-NetFirewallApplicationFilter | Where-Object { $_.Program -like '*Les Baux Kin*s.exe' } | Get-NetFirewallRule | Remove-NetFirewallRule } catch { };" +
                "New-NetFirewallRule -DisplayName 'Les Baux Kinés' -Direction Inbound -Action Allow -Program $exe -Profile Any | Out-Null;" +
                "New-NetFirewallRule -DisplayName 'Les Baux Kinés - synchro TCP 47812' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 47812 -Profile Any | Out-Null;" +
                "New-NetFirewallRule -DisplayName 'Les Baux Kinés - découverte UDP 47811' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 47811 -Profile Any | Out-Null;" +
                "New-NetFirewallRule -DisplayName 'Les Baux Kinés - nom baux-kines.local (mDNS UDP 5353)' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 5353 -Program $exe -Profile Any | Out-Null;" +
                "exit 0";
            if (Environment.GetEnvironmentVariable("LBK_FIREWALL_DRYRUN") == "1") return ps; // tests : script seulement
            var psi = new ProcessStartInfo("powershell.exe",
                "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -EncodedCommand " + Convert.ToBase64String(Encoding.Unicode.GetBytes(ps)))
            { UseShellExecute = true, Verb = "runas", WindowStyle = ProcessWindowStyle.Hidden };
            return await Task.Run(() =>
            {
                try
                {
                    using (var p = Process.Start(psi))
                    {
                        if (!p.WaitForExit(120000)) return (object)"délai dépassé";
                        return p.ExitCode == 0 ? (object)true : (object)("code " + p.ExitCode);
                    }
                }
                catch (System.ComponentModel.Win32Exception ex)
                {
                    if (ex.NativeErrorCode == 1223) return (object)"annule"; // UAC refusé
                    return (object)ex.Message;
                }
            });
        }

        async Task<string> VacancesFetch()
        {
            string depuis = DateTime.Today.AddYears(-1).ToString("yyyy-MM-dd");
            string url = "https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records" +
                "?where=" + Uri.EscapeDataString("location=\"Montpellier\" and end_date>=\"" + depuis + "\"") +
                "&order_by=start_date&limit=100&select=description,start_date,end_date,population";
            using (var wc = NewClient())
            {
                wc.Headers[HttpRequestHeader.Accept] = "application/json";
                return await wc.DownloadStringTaskAsync(url);
            }
        }

        // ---------------- Mises à jour (GitHub Releases) ----------------
        const string UpdateRepo = "aucunlien34/les-baux-kines";

        // Signature des mises à jour (2.31.0) : la clé privée reste hors de GitHub (host/signer.mjs). Une version publiée sans elle n'est ni proposée ni installée.
        // Fichier LesBauxKines-X.Y.Z.sig : « lbk1 X.Y.Z zip=… exe=… » (empreintes SHA-256), puis la signature RSA de cette ligne.
        const string CleMaj = "<RSAKeyValue><Modulus>sIbQ9lKXjPlnSb0yMZjIGDR1sFsj8h1Pbv6uY1dTMMD65bxzfb69v6BTLw6z/OIJ9m0LyEgOTQ48q8OEDJ9osGD0XuHg1V90M5BsHIXK8AYCN+issjeGk1WrC5Nt1LAap8Xyl/TDm49MbiTIRkaStARnCaD3LnOONe5+ot1sTYzfT2DOtDPpMeNdCcpe7LQWJn5AjJnX8/ObBy46ftJhgxgT+mVHo4I4e7RhY6yIFcVqVO/Zh/Atif4lcjXnyZZuQlWWXtEbZU0y5lEe9+1zECvgHqrTXpx9m8DyuIBpqVqBDKmXUm8/3KD2hM0THWpjwiAEdthJSiRH37OJUb5G+7R0M+VVr5B+8KvJHhirCwZd161q3Q9lS6b2eugz2PI8R4ZLw21zXN8lfxaE/8xXfhsaJIU/gGzQZsWhgdpQ00Db9DyyPDIrWvQCl0ka25GMf3DkStHXK2iY/HOwVMgVUTR7bT2EEHt9MXMEm8UzXPM2cSO8Tt8MtJ73CCNL3Tib</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>";
#if ESSAI
        // Application de test seulement (tests/construire.ps1) : absent de la version publiée
        static string ClePublique { get { return Environment.GetEnvironmentVariable("LBK_ESSAI_CLE") ?? CleMaj; } }
        static string BaseMaj { get { return Environment.GetEnvironmentVariable("LBK_ESSAI_BASE") ?? "https://github.com/" + UpdateRepo + "/releases/download/"; } }
#else
        static string ClePublique { get { return CleMaj; } }
        static string BaseMaj { get { return "https://github.com/" + UpdateRepo + "/releases/download/"; } }
#endif

        // Empreintes signées { zip, exe } de cette version ; refus si la signature manque, est fausse, ou parle d'une autre version
        static Dictionary<string, string> LireSignature(string texte, string version)
        {
            var l = (texte ?? "").Replace("\r", "").Split('\n');
            var m = System.Text.RegularExpressions.Regex.Match(l[0], "^lbk1 (\\d+\\.\\d+\\.\\d+) zip=([0-9a-f]{64}) exe=([0-9a-f]{64})$");
            bool bonne = false;
            if (m.Success && l.Length > 1)
                try
                {
                    using (var rsa = new System.Security.Cryptography.RSACryptoServiceProvider())
                    {
                        rsa.PersistKeyInCsp = false;
                        rsa.FromXmlString(ClePublique);
                        bonne = rsa.VerifyData(Encoding.UTF8.GetBytes(l[0]), "SHA256", Convert.FromBase64String(l[1]));
                    }
                }
                catch { }
            if (!bonne || m.Groups[1].Value != version) throw new Exception("signature absente ou fausse, rien n'a été installé.");
            return new Dictionary<string, string> { { "zip", m.Groups[2].Value }, { "exe", m.Groups[3].Value } };
        }

        static WebClient NewClient()
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12 | (SecurityProtocolType)12288; // TLS 1.2 + 1.3
            var wc = new WebClient { Encoding = Encoding.UTF8 };
            wc.Headers[HttpRequestHeader.UserAgent] = "LesBauxKines-Updater";
            wc.Headers[HttpRequestHeader.Accept] = "application/vnd.github+json";
            return wc;
        }

        // L'application installée (via l'installateur) peut se mettre à jour toute seule ;
        // la version portable propose seulement la page de téléchargement.
        bool IsInstalledCopy()
        {
            if (Environment.GetEnvironmentVariable("LBK_SETUP_TEST") != null) return true;
            string installed = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", AppName);
            return Path.GetFullPath(appDir).TrimEnd('\\').Equals(Path.GetFullPath(installed).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);
        }

        static int CompareVersions(string a, string b)
        {
            Version va, vb;
            if (!Version.TryParse(a, out va) || !Version.TryParse(b, out vb)) return 0;
            return va.CompareTo(vb);
        }

        async Task<object> CheckUpdate()
        {
            string api = Environment.GetEnvironmentVariable("LBK_UPDATE_URL") ?? ("https://api.github.com/repos/" + UpdateRepo + "/releases/latest");
            string body;
            using (var wc = NewClient()) body = await wc.DownloadStringTaskAsync(api);
            var rel = json.Deserialize<Dictionary<string, object>>(body);
            string latest = Convert.ToString(rel["tag_name"]).TrimStart('v', 'V');
            var result = new Dictionary<string, object> {
                { "current", AppVersion.Value }, { "latest", latest },
                { "available", CompareVersions(latest, AppVersion.Value) > 0 },
                { "notes", rel.ContainsKey("body") ? Convert.ToString(rel["body"]) : "" },
                { "pageUrl", Convert.ToString(rel["html_url"]) },
                { "installed", IsInstalledCopy() },
            };
            bool signee = false;
            var assets = rel["assets"] as System.Collections.ArrayList;
            if (assets != null)
            {
                foreach (Dictionary<string, object> a in assets)
                {
                    string name = Convert.ToString(a["name"]);
                    string digest = a.ContainsKey("digest") && a["digest"] != null ? Convert.ToString(a["digest"]) : null;
                    if (name.StartsWith("LesBauxKines-Installation-") && name.EndsWith(".exe"))
                    {
                        result["assetUrl"] = Convert.ToString(a["browser_download_url"]);
                        result["assetSize"] = a["size"];
                        if (digest != null) result["digest"] = digest;
                    }
                    else if (name == "LesBauxKines-" + latest + ".sig") signee = true;
                    // Depuis 1.5.2 : mise à jour par l'archive portable (pas d'installateur, que les antivirus bloquent)
                    else if (name.StartsWith("LesBauxKines-portable-") && name.EndsWith(".zip"))
                    {
                        result["zipUrl"] = Convert.ToString(a["browser_download_url"]);
                        result["zipSize"] = a["size"];
                        if (digest != null) result["zipDigest"] = digest;
                    }
                }
            }
            // Publiée mais pas encore signée : pas proposée
            if (!signee && true.Equals(result["available"])) { result["available"] = false; result["enAttente"] = true; }
            return result;
        }

        // Dossier fixe (et non %TEMP%) : un antivirus peut l'exclure en une seule exception de dossier
        static string UpdateDir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Les Baux Kines", "MisesAJour"); } }

        // Renseignés quand une mise à jour est appliquée : Main relance la nouvelle version après la fermeture
        public static string RelaunchExe;
        // Mise à jour faite sans personne devant l'écran : la fenêtre revient comme elle était (LBK_REPRISE = cachee | reduite)
        public static string RelaunchEtat;
        readonly string reprise = Environment.GetEnvironmentVariable("LBK_REPRISE") ?? "";

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (reprise == "cachee" && tray != null) Hide();
        }

        public static int BrowserPid;

        async Task<string> Download(string url, string file, string expectedSize, string digest)
        {
            if (string.IsNullOrEmpty(url) || !url.StartsWith(BaseMaj))
                throw new Exception("Adresse de mise à jour invalide.");
            using (var wc = NewClient())
            {
                wc.Headers[HttpRequestHeader.Accept] = "application/octet-stream";
                await wc.DownloadFileTaskAsync(url, file);
            }
            // Contrôle d'intégrité : taille et empreinte SHA-256 publiées par GitHub
            long size = new FileInfo(file).Length;
            if (expectedSize != null && size.ToString() != expectedSize) { File.Delete(file); throw new Exception("Téléchargement incomplet, réessayez."); }
            if (digest != null && digest.StartsWith("sha256:"))
            {
                string actual;
                using (var sha = System.Security.Cryptography.SHA256.Create())
                using (var fs = File.OpenRead(file))
                    actual = BitConverter.ToString(sha.ComputeHash(fs)).Replace("-", "").ToLowerInvariant();
                if (actual != digest.Substring(7).ToLowerInvariant()) { File.Delete(file); throw new Exception("Le fichier téléchargé est altéré : mise à jour annulée."); }
            }
            return file;
        }

        async Task<object> InstallUpdate(Dictionary<string, object> a)
        {
            string updDir = UpdateDir;
            Directory.CreateDirectory(updDir);
            foreach (string old in Directory.GetFiles(updDir)) { try { File.Delete(old); } catch { } }

            // Adresses et empreintes : d'après la version et sa signature, jamais d'après ce que l'interface ou GitHub annonce
            string version = Str(a, "latest") ?? "";
            if (!System.Text.RegularExpressions.Regex.IsMatch(version, "^\\d+\\.\\d+\\.\\d+$") || CompareVersions(version, AppVersion.Value) <= 0) throw new Exception("version non valable.");
            string dossierMaj = BaseMaj + "v" + version + "/", fichierSig = Path.Combine(updDir, "signature.sig");
            try { await Download(dossierMaj + "LesBauxKines-" + version + ".sig", fichierSig, null, null); }
            catch (WebException ex) { var rep = ex.Response as HttpWebResponse; if (rep != null && rep.StatusCode == HttpStatusCode.NotFound) throw new Exception("signature absente ou fausse, rien n'a été installé."); throw; }
            var sig = LireSignature(File.ReadAllText(fichierSig, Encoding.UTF8), version);

            if (Str(a, "zipUrl") != null)
            {
                // Mise à jour sans installateur : l'application remplace elle-même ses fichiers puis redémarre
                string zip = Path.Combine(updDir, "LesBauxKines-" + version + ".zip");
                await Download(dossierMaj + "LesBauxKines-portable-" + version + ".zip", zip, null, "sha256:" + sig["zip"]);
                await Task.Run(() => ApplyZip(zip));
                try { File.Delete(zip); } catch { }
                try { BrowserPid = (int)web.CoreWebView2.BrowserProcessId; } catch { }
                RelaunchExe = Application.ExecutablePath;
                RelaunchEtat = !a.ContainsKey("seule") ? "" : !Visible ? "cachee" : WindowState == FormWindowState.Minimized ? "reduite" : "";
                BeginInvoke((Action)(async () => { await Task.Delay(300); Quitter(); }));
                return true;
            }

            // Ancien mode (release sans archive portable) : installateur
            string file = Path.Combine(updDir, "LesBauxKines-mise-a-jour-" + Guid.NewGuid().ToString("N").Substring(0, 8) + ".exe");
            await Download(dossierMaj + "LesBauxKines-Installation-" + version + ".exe", file, null, "sha256:" + sig["exe"]);
            // L'installateur ferme l'application, sauvegarde les données, installe puis relance
            Process.Start(new ProcessStartInfo(file, "/silent /relaunch") { UseShellExecute = false });
            BeginInvoke((Action)(async () => { await Task.Delay(800); Quitter(); }));
            return true;
        }

        // Extrait l'archive portable et remplace les fichiers de l'application en place.
        // Un fichier en cours d'utilisation (l'exe, les DLL) peut être renommé : l'ancien devient « .old »,
        // supprimé au démarrage suivant. En cas d'erreur, tout est remis en place.
        void ApplyZip(string zip)
        {
            string root = appDir.TrimEnd('\\');
            string exeName = Path.GetFileName(Application.ExecutablePath);
            var files = new List<KeyValuePair<string, byte[]>>();
            using (var arc = System.IO.Compression.ZipFile.OpenRead(zip))
            {
                var entries = arc.Entries.Where(e => !string.IsNullOrEmpty(e.Name)).ToList();
                // L'archive contient un dossier « Les Baux Kinés\… » : on retire ce premier niveau
                string prefix = null;
                var firsts = entries.Select(e => e.FullName.Replace('/', '\\')).Select(n => n.IndexOf('\\') > 0 ? n.Substring(0, n.IndexOf('\\') + 1) : "").Distinct().ToList();
                if (firsts.Count == 1 && firsts[0] != "") prefix = firsts[0];
                foreach (var e in entries)
                {
                    string rel = e.FullName.Replace('/', '\\');
                    if (prefix != null) rel = rel.Substring(prefix.Length);
                    if (rel.Contains("..") || Path.IsPathRooted(rel)) throw new Exception("Archive de mise à jour invalide.");
                    using (var s = e.Open())
                    using (var ms = new MemoryStream())
                    {
                        s.CopyTo(ms);
                        files.Add(new KeyValuePair<string, byte[]>(rel, ms.ToArray()));
                    }
                }
            }
            if (!files.Any(f => f.Key.Equals(exeName, StringComparison.OrdinalIgnoreCase)) || !files.Any(f => f.Key.StartsWith("renderer\\", StringComparison.OrdinalIgnoreCase)))
                throw new Exception("Archive de mise à jour incomplète : mise à jour annulée.");

            BackupData();

            var done = new List<string[]>(); // { cible, ancien renommé ou null }
            try
            {
                foreach (var f in files)
                {
                    string target = Path.Combine(root, f.Key);
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    string tmp = target + ".new";
                    File.WriteAllBytes(tmp, f.Value);
                    string moved = null;
                    if (File.Exists(target))
                    {
                        moved = target + ".old";
                        if (File.Exists(moved)) { try { File.Delete(moved); } catch { moved = target + "." + Guid.NewGuid().ToString("N").Substring(0, 6) + ".old"; } }
                        File.Move(target, moved);
                    }
                    done.Add(new[] { target, moved });
                    File.Move(tmp, target);
                }
            }
            catch
            {
                for (int i = done.Count - 1; i >= 0; i--)
                {
                    try
                    {
                        string target = done[i][0], moved = done[i][1];
                        if (File.Exists(target)) File.Delete(target);
                        if (moved != null) File.Move(moved, target);
                    }
                    catch { }
                }
                foreach (var f in files) { try { File.Delete(Path.Combine(root, f.Key) + ".new"); } catch { } }
                throw;
            }

            // Version affichée dans « Applications » de Windows
            try
            {
                string key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\LesBauxKines" + (Environment.GetEnvironmentVariable("LBK_SETUP_TEST") != null ? "_TEST" : "");
                using (var k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(key, true))
                {
                    if (k != null)
                    {
                        var v = FileVersionInfo.GetVersionInfo(Path.Combine(root, exeName));
                        k.SetValue("DisplayVersion", v.FileMajorPart + "." + v.FileMinorPart + "." + v.FileBuildPart);
                    }
                }
            }
            catch { }
        }

        // Copie de sécurité des données avant mise à jour (10 dernières conservées, comme l'installateur)
        void BackupData()
        {
            if (!File.Exists(DataFile)) return;
            string dir = Path.Combine(dataDir, "Sauvegardes");
            Directory.CreateDirectory(dir);
            File.Copy(DataFile, Path.Combine(dir, "avant mise à jour " + AppVersion.Value + " - " + DateTime.Now.ToString("yyyy-MM-dd HH'h'mm'm'ss") + ".json"), true);
            try { if (File.Exists(AgendaFile)) File.Copy(AgendaFile, Path.Combine(dir, "agenda avant mise à jour " + AppVersion.Value + ".json"), true); } catch { }
            foreach (var old in new DirectoryInfo(dir).GetFiles("avant mise à jour *.json").OrderByDescending(f => f.LastWriteTimeUtc).Skip(10))
            {
                try { old.Delete(); } catch { }
            }
        }

        // Au démarrage : suppression des fichiers remplacés lors de la dernière mise à jour
        public static void CleanupOldFiles()
        {
            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    foreach (string f in Directory.GetFiles(AppDomain.CurrentDomain.BaseDirectory, "*.old", SearchOption.AllDirectories)) { try { File.Delete(f); } catch { } }
                    foreach (string f in Directory.GetFiles(AppDomain.CurrentDomain.BaseDirectory, "*.new", SearchOption.AllDirectories)) { try { File.Delete(f); } catch { } }
                }
                catch { }
            });
        }

        static void OpenExternal(string url)
        {
            if (url != null && (url.StartsWith("https://") || url.StartsWith("http://") || url.StartsWith("mailto:")))
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
    }

    // ---------------- Sélecteur de dossier moderne (IFileOpenDialog) ----------------
    static class FolderPicker
    {
        [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
        class FileOpenDialogCom { }

        [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IFileDialog
        {
            [PreserveSig] int Show(IntPtr parent);
            void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
            void SetFileTypeIndex(uint iFileType);
            void GetFileTypeIndex(out uint piFileType);
            void Advise(IntPtr pfde, out uint pdwCookie);
            void Unadvise(uint dwCookie);
            void SetOptions(uint fos);
            void GetOptions(out uint pfos);
            void SetDefaultFolder(IShellItem psi);
            void SetFolder(IShellItem psi);
            void GetFolder(out IShellItem ppsi);
            void GetCurrentSelection(out IShellItem ppsi);
            void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
            void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
            void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
            void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
            void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
            void GetResult(out IShellItem ppsi);
        }

        [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IShellItem
        {
            void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
            void GetParent(out IShellItem ppsi);
            void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
        static extern void SHCreateItemFromParsingName(string pszPath, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, out IShellItem ppv);

        public static string Pick(IntPtr owner, string title, string initial)
        {
            var dlg = (IFileDialog)new FileOpenDialogCom();
            try
            {
                dlg.SetOptions(0x20 | 0x40 | 0x800); // PICKFOLDERS | FORCEFILESYSTEM | PATHMUSTEXIST
                dlg.SetTitle(title);
                if (!string.IsNullOrEmpty(initial) && Directory.Exists(initial))
                {
                    try
                    {
                        IShellItem folder;
                        SHCreateItemFromParsingName(initial, IntPtr.Zero, typeof(IShellItem).GUID, out folder);
                        dlg.SetFolder(folder);
                    }
                    catch { }
                }
                if (dlg.Show(owner) != 0) return null; // annulé
                IShellItem item;
                dlg.GetResult(out item);
                string path;
                item.GetDisplayName(0x80058000, out path); // SIGDN_FILESYSPATH
                return path;
            }
            finally { Marshal.ReleaseComObject(dlg); }
        }
    }

    // Écriture sûre d'un fichier : fichier temporaire puis remplacement, avec nouvelles tentatives.
    // Si un autre programme (antivirus, indexation, OneDrive…) bloque le remplacement, le contenu est écrit par-dessus.
    static class Fichiers
    {
        static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);

        public static void Ecrire(string file, string content, string backup)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            string tmp = file + ".tmp";
            File.WriteAllText(tmp, content, Utf8);
            Exception last = null;
            for (int i = 0; i < 6; i++)
            {
                try
                {
                    if (File.Exists(file))
                    {
                        var attr = File.GetAttributes(file);
                        if ((attr & FileAttributes.ReadOnly) != 0) File.SetAttributes(file, attr & ~FileAttributes.ReadOnly);
                        File.Replace(tmp, file, backup, true);
                    }
                    else File.Move(tmp, file);
                    return;
                }
                catch (IOException ex) { last = ex; }
                catch (UnauthorizedAccessException ex) { last = ex; }
                Thread.Sleep(150 * (i + 1));
            }
            // Dernier recours : copie de sauvegarde puis écriture directe par-dessus
            try
            {
                if (backup != null && File.Exists(file)) { try { File.Copy(file, backup, true); } catch { } }
                File.Copy(tmp, file, true);
                try { File.Delete(tmp); } catch { }
            }
            catch (Exception ex)
            {
                throw new IOException("Impossible d'enregistrer " + Path.GetFileName(file) + " (fichier bloqué par un autre programme ?) : " + ex.Message, last ?? ex);
            }
        }
    }

    static class Native
    {
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
        [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] static extern uint AssocQueryString(int flags, int str, string assoc, string extra, StringBuilder outStr, ref uint outLen);

        // Application qui ouvre les liens « mailto: » (Outlook, Courrier, Thunderbird…), ou null si aucune
        public static string MailApp()
        {
            try
            {
                const int ASSOCF_IS_PROTOCOL = 0x1000, ASSOCSTR_EXECUTABLE = 2, ASSOCSTR_FRIENDLYAPPNAME = 4;
                uint n = 1024; var sb = new StringBuilder(1024);
                if (AssocQueryString(ASSOCF_IS_PROTOCOL, ASSOCSTR_EXECUTABLE, "mailto", null, sb, ref n) != 0 || sb.Length == 0) return null;
                string exe = sb.ToString();
                // Pas de messagerie : Windows renvoie son sélecteur « Ouvrir avec »
                string bin = Path.GetFileName(exe).ToLowerInvariant();
                if (bin == "openwith.exe" || bin == "rundll32.exe") return null;
                n = 1024; sb = new StringBuilder(1024);
                string name = AssocQueryString(ASSOCF_IS_PROTOCOL, ASSOCSTR_FRIENDLYAPPNAME, "mailto", null, sb, ref n) == 0 && sb.Length > 0 ? sb.ToString() : Path.GetFileNameWithoutExtension(exe);
                return name;
            }
            catch { return null; }
        }

        [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr apres, string classe, string titre);
        [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);

        // Icônes de programmes qui ne tournent plus : Windows les retire quand la souris passe dessus. On simule ce passage.
        public static void EffacerIconesMortes()
        {
            try
            {
                IntPtr z = IntPtr.Zero, zone = FindWindowEx(FindWindowEx(z, z, "Shell_TrayWnd", null), z, "TrayNotifyWnd", null), pager = zone == z ? z : FindWindowEx(zone, z, "SysPager", null);
                var barres = new List<IntPtr>();
                foreach (IntPtr p in new[] { pager, zone, FindWindowEx(z, z, "NotifyIconOverflowWindow", null) })
                {
                    if (p == z) continue;
                    for (IntPtr b = FindWindowEx(p, z, "ToolbarWindow32", null); b != z; b = FindWindowEx(p, b, "ToolbarWindow32", null)) barres.Add(b);
                }
                foreach (IntPtr b in barres)
                {
                    RECT r;
                    if (!GetClientRect(b, out r)) continue;
                    for (int y = 4; y < r.B; y += 8) for (int x = r.R - 4; x > 0; x -= 8) PostMessage(b, 0x0200, z, (IntPtr)((y << 16) | x));
                }
            }
            catch { }
        }

        public static void FocusExisting()
        {
            var me = Process.GetCurrentProcess();
            foreach (var p in Process.GetProcessesByName(me.ProcessName))
            {
                if (p.Id == me.Id || p.MainWindowHandle == IntPtr.Zero) continue;
                if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
                SetForegroundWindow(p.MainWindowHandle);
                return;
            }
        }
    }
}
