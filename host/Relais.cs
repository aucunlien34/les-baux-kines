// Accès hors du cabinet par un nom de domaine (option, désactivée par défaut) : un tunnel sortant (programme cloudflared de
// Cloudflare) relie le domaine à ce PC, sans rien ouvrir sur la box.
//  - Le tunnel n'aboutit qu'ici, sur un port à part, local au PC (port de la synchronisation + 2) : ni l'association d'un
//    téléphone, ni les fichiers, ni la liaison entre PC n'y sont accessibles.
//  - Le service du tunnel peut lire ce qu'il transporte : demandes et réponses sont donc chiffrées de bout en bout entre le
//    téléphone et ce PC. La clé vient du jeton du téléphone, créé au cabinet, qui ne circule jamais en clair par le tunnel.
//  Demande  : [1][identifiant 16][iv 16][contenu chiffré][signature 32]     AES-256-CBC, puis HMAC-SHA256 sur tout ce qui précède
//  Réponse  : [iv 16][contenu chiffré][signature 32]                        signature liée à l'iv de la demande
//  Contenu  : [longueur 4][en-tête JSON][corps]
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace LesBauxKines
{
    class Relais
    {
        const int Tete = 33, Signature = 32, TailleMax = 100 * 1024 * 1024, Ensemble = 40;
        static readonly TimeSpan Fenetre = TimeSpan.FromMinutes(10); // une demande plus ancienne est refusée (envoi long compris)

        readonly MobileServer mobile;
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        readonly object gate = new object();
        readonly Dictionary<string, DateTime> vues = new Dictionary<string, DateTime>(); // demandes déjà reçues : jamais exécutées deux fois
        DateTime demarre;
        TcpListener ecoute;
        int enCours;
        public readonly int Port;

        public Relais(MobileServer mobile, int port) { this.mobile = mobile; Port = port; }

        // ---------------- Mise en route (réglage du cabinet) ----------------
        public string Erreur;
        public void Regler(bool actif, string jeton)
        {
            if (!actif) { Arreter(); return; }
            lock (gate)
            {
                if (ecoute == null)
                {
                    try
                    {
                        var l = new TcpListener(IPAddress.Loopback, Port) { ExclusiveAddressUse = true };
                        l.Start();
                        ecoute = l; demarre = DateTime.UtcNow; Erreur = null;
                        Task.Run(() => Accepter(l));
                    }
                    catch (Exception ex) { Erreur = "Port " + Port + " indisponible : " + ex.Message; return; }
                }
            }
            Tunnel(jeton);
        }
        public void Arreter()
        {
            lock (gate) { if (ecoute != null) { try { ecoute.Stop(); } catch { } ecoute = null; } }
            Tunnel(null);
        }

        async Task Accepter(TcpListener l)
        {
            while (true)
            {
                TcpClient c;
                try { c = await l.AcceptTcpClientAsync(); }
                catch (ObjectDisposedException) { return; }
                catch { if (ecoute != l) return; c = null; }
                if (c == null) { await Task.Delay(500); continue; }
                if (Interlocked.Increment(ref enCours) > Ensemble) { Interlocked.Decrement(ref enCours); c.Close(); continue; }
                var _ = Task.Run(async () =>
                {
                    try
                    {
                        using (c)
                        using (var minuteur = new Timer(x => { try { c.Close(); } catch { } }, null, 15000, Timeout.Infinite))
                            await Servir(c.GetStream(), (s) => { try { minuteur.Change(s * 1000, Timeout.Infinite); } catch { } });
                    }
                    catch { }
                    finally { Interlocked.Decrement(ref enCours); }
                });
            }
        }

        async Task Servir(Stream brut, Action<int> delai)
        {
            var s = new BufferedStream(brut, 65536); // lecture seulement ; les réponses partent par « brut »
            var hdr = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            string premiere = await Ligne(s);
            for (int i = 0; ; i++) { string l = await Ligne(s); if (l == "") break; if (i > 100) return; int k = l.IndexOf(':'); if (k > 0) hdr[l.Substring(0, k).Trim()] = l.Substring(k + 1).Trim(); }
            var p = premiere.Split(' ');
            if (p.Length < 2) return;
            string chemin = p[1].Split('?')[0];
            if (p[0] == "OPTIONS") { await MobileServer.Repondre(brut, 204, "text/plain", new byte[0]); return; }
            if (p[0] == "GET" && chemin == "/verif") { await MobileServer.Repondre(brut, 200, "application/json", Encoding.ASCII.GetBytes("{\"lbk\":true}")); return; }
            if (p[0] != "POST" || chemin != "/r") { await MobileServer.Repondre(brut, 404, "text/plain", new byte[0]); return; }

            // Corps : longueur annoncée, ou envoyé par morceaux
            string v;
            var corps = new Corps(s, hdr.TryGetValue("Transfer-Encoding", out v) && v.ToLowerInvariant().Contains("chunked"), hdr.TryGetValue("Content-Length", out v) ? v : null);
            // L'identifiant d'abord : un inconnu ne peut rien faire garder en mémoire
            var tete = await corps.Lire(Tete, true);
            Cles cles = tete.Length == Tete && tete[0] == 1 ? Trouver(tete) : null;
            if (cles == null) { await MobileServer.Repondre(brut, 404, "application/json", Encoding.UTF8.GetBytes("{\"err\":\"inconnu\"}")); return; }
            delai(600);
            var reste = await corps.Lire(TailleMax, false);
            delai(120);
            int n = reste.Length - Signature;
            if (n < 16 || n % 16 != 0 || !Egal(Signer(cles.SigneTel, tete, reste, 0, n), reste, n)) { await MobileServer.Repondre(brut, 403, "application/json", Encoding.UTF8.GetBytes("{\"err\":\"illisible\"}")); return; }
            var iv = tete.Skip(17).Take(16).ToArray();
            byte[] clair = Coder(cles.ChiffreTel, iv, reste, 0, n, false);
            int lt = (clair[0] << 24) | (clair[1] << 16) | (clair[2] << 8) | clair[3];
            if (lt < 2 || lt > clair.Length - 4) return;
            var t = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(clair, 4, lt));
            var contenu = new byte[clair.Length - 4 - lt];
            Buffer.BlockCopy(clair, 4 + lt, contenu, 0, contenu.Length);

            int statut; byte[] rep;
            string refus = Refus(Convert.ToInt64(t["t"]), Convert.ToBase64String(iv));
            // Horloge du téléphone décalée : rien n'est exécuté, il reçoit l'heure du PC et recommence
            if (refus != null) { statut = 409; rep = Encoding.UTF8.GetBytes(json.Serialize(new Dictionary<string, object> { { refus, Maintenant() }, { "err", "Demande refusée : réessayez." } })); }
            else
            {
                var r = await mobile.ParRelais(t["m"] as string, t["c"] as string, t["k"] as string, contenu);
                statut = r.Key; rep = r.Value;
            }
            var ent = Encoding.UTF8.GetBytes("{\"s\":" + statut + "}");
            var plein = new byte[4 + ent.Length + rep.Length];
            plein[3] = (byte)ent.Length;
            Buffer.BlockCopy(ent, 0, plein, 4, ent.Length);
            Buffer.BlockCopy(rep, 0, plein, 4 + ent.Length, rep.Length);
            var iv2 = new byte[16];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(iv2);
            var ch = Coder(cles.ChiffrePc, iv2, plein, 0, plein.Length, true);
            var sortie = new byte[16 + ch.Length + Signature];
            Buffer.BlockCopy(iv2, 0, sortie, 0, 16);
            Buffer.BlockCopy(ch, 0, sortie, 16, ch.Length);
            Buffer.BlockCopy(Signer(cles.SignePc, iv, sortie, 0, 16 + ch.Length), 0, sortie, 16 + ch.Length, Signature);
            await MobileServer.Repondre(brut, 200, "application/octet-stream", sortie);
        }

        static long Maintenant() { return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds; }
        string Refus(long t, string iv)
        {
            var le = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(t);
            var mtn = DateTime.UtcNow;
            // Avant la mise en route : la mémoire des demandes déjà reçues n'existait pas encore
            if (le < demarre || le < mtn - Fenetre || le > mtn + Fenetre) return "heure";
            lock (vues)
            {
                if (vues.Count > 500) foreach (var k in vues.Where(x => mtn - x.Value > Fenetre + Fenetre).Select(x => x.Key).ToList()) vues.Remove(k);
                if (vues.ContainsKey(iv)) return "dejaRecue";
                vues[iv] = mtn;
            }
            return null;
        }

        // ---------------- Chiffrement ----------------
        class Cles { public byte[] Id, ChiffreTel, SigneTel, ChiffrePc, SignePc; }
        readonly Dictionary<string, Cles> connues = new Dictionary<string, Cles>(); // par empreinte de jeton
        static byte[] Hmac(byte[] cle, string t) { using (var h = new HMACSHA256(cle)) return h.ComputeHash(Encoding.ASCII.GetBytes(t)); }
        Cles Trouver(byte[] tete)
        {
            var id = tete.Skip(1).Take(16).ToArray();
            lock (connues)
            {
                var emp = mobile.Empreintes();
                foreach (var k in connues.Keys.Where(x => !emp.Contains(x)).ToList()) connues.Remove(k); // téléphone retiré
                foreach (var e in emp.Where(x => !connues.ContainsKey(x)))
                {
                    try { var k = Convert.FromBase64String(e); connues[e] = new Cles { Id = Hmac(k, "lbk-relais id").Take(16).ToArray(), ChiffreTel = Hmac(k, "lbk-relais chiffre tel"), SigneTel = Hmac(k, "lbk-relais signe tel"), ChiffrePc = Hmac(k, "lbk-relais chiffre pc"), SignePc = Hmac(k, "lbk-relais signe pc") }; }
                    catch (FormatException) { }
                }
                return connues.Values.FirstOrDefault(c => c.Id.SequenceEqual(id));
            }
        }
        static byte[] Signer(byte[] cle, byte[] avant, byte[] b, int de, int n)
        {
            using (var h = new HMACSHA256(cle)) { h.TransformBlock(avant, 0, avant.Length, null, 0); h.TransformFinalBlock(b, de, n); return h.Hash; }
        }
        static bool Egal(byte[] a, byte[] b, int de) { int d = 0; for (int i = 0; i < a.Length; i++) d |= a[i] ^ b[de + i]; return d == 0; }
        static byte[] Coder(byte[] cle, byte[] iv, byte[] b, int de, int n, bool chiffrer)
        {
            using (var a = new AesCryptoServiceProvider { KeySize = 256, Mode = CipherMode.CBC, Padding = PaddingMode.PKCS7, Key = cle, IV = iv })
            using (var t = chiffrer ? a.CreateEncryptor() : a.CreateDecryptor()) return t.TransformFinalBlock(b, de, n);
        }

        // ---------------- Lecture HTTP ----------------
        static async Task<string> Ligne(Stream s)
        {
            var l = new List<byte>(); var un = new byte[1];
            while (l.Count < 8192)
            {
                if (await s.ReadAsync(un, 0, 1) <= 0) throw new IOException("Connexion interrompue.");
                if (un[0] == 10) { if (l.Count > 0 && l[l.Count - 1] == 13) l.RemoveAt(l.Count - 1); return Encoding.UTF8.GetString(l.ToArray()); }
                l.Add(un[0]);
            }
            throw new IOException("Ligne trop longue.");
        }
        class Corps
        {
            readonly Stream s; readonly bool morceaux; long reste; bool fini, entame;
            public Corps(Stream s, bool morceaux, string longueur)
            {
                this.s = s; this.morceaux = morceaux;
                if (!morceaux && (!long.TryParse(longueur, out reste) || reste < 0 || reste > TailleMax)) throw new IOException("Taille refusée.");
            }
            // exact : s'arrête à « max » octets ; sinon lit tout, et refuse au-delà de « max »
            public async Task<byte[]> Lire(int max, bool exact)
            {
                var ms = new MemoryStream(); var buf = new byte[65536];
                while (!fini)
                {
                    if (exact && ms.Length == max) break;
                    if (reste == 0)
                    {
                        if (!morceaux) { fini = true; break; }
                        if (entame) await Ligne(s);
                        entame = true;
                        reste = long.Parse((await Ligne(s)).Split(';')[0].Trim(), System.Globalization.NumberStyles.AllowHexSpecifier);
                        if (reste < 0) throw new IOException("Taille refusée.");
                        if (reste == 0) { fini = true; break; }
                    }
                    if (!exact && ms.Length + reste > max) throw new IOException("Envoi trop volumineux.");
                    int r = await s.ReadAsync(buf, 0, (int)Math.Min(Math.Min(buf.Length, reste), exact ? max - ms.Length : long.MaxValue));
                    if (r <= 0) throw new IOException("Connexion interrompue.");
                    ms.Write(buf, 0, r); reste -= r;
                }
                return ms.ToArray();
            }
        }

        // ---------------- Tunnel : cloudflared, installé par le cabinet, lancé et arrêté avec l'application ----------------
        string jetonEnCours;
        Process programme;
        int tour;
        bool relie;
        string souci;
        public static string Programme()
        {
#if ESSAI
            string essai = Environment.GetEnvironmentVariable("LBK_CLOUDFLARED");
            if (essai != null) return File.Exists(essai) ? essai : null;
#endif
            foreach (string d in new[] { "ProgramFiles(x86)", "ProgramFiles", "ProgramW6432" })
            {
                string b = Environment.GetEnvironmentVariable(d);
                if (string.IsNullOrEmpty(b)) continue;
                string f = Path.Combine(b, "cloudflared", "cloudflared.exe");
                if (File.Exists(f)) return f;
            }
            return null;
        }
        // Jeton donné par Cloudflare, seul ou dans la commande à copier (« cloudflared.exe service install eyJ… »)
        public static string LireJeton(string texte)
        {
            foreach (Match m in Regex.Matches(texte ?? "", "eyJ[A-Za-z0-9+/=_-]{40,}"))
                try
                {
                    string b = m.Value.Replace('-', '+').Replace('_', '/').TrimEnd('=');
                    var d = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(Convert.FromBase64String(b.PadRight((b.Length + 3) / 4 * 4, '='))));
                    if (d.ContainsKey("a") && d.ContainsKey("t") && d.ContainsKey("s")) return m.Value;
                }
                catch { }
            return null;
        }
        void Tunnel(string jeton)
        {
            if (string.IsNullOrEmpty(jeton)) jeton = null;
            lock (gate)
            {
                bool vivant = programme != null;
                if (jeton == jetonEnCours && (jeton == null || vivant)) return;
                jetonEnCours = jeton; relie = false; souci = null;
                int no = ++tour;
                if (programme != null) { try { programme.Kill(); } catch { } programme = null; }
                if (jeton != null) Lancer(no, jeton, 5);
            }
        }
        // Sous « gate »
        void Lancer(int no, string jeton, int attente)
        {
            string exe = Programme();
            if (exe == null) { jetonEnCours = null; return; }
            try
            {
                var psi = new ProcessStartInfo(exe, "tunnel --no-autoupdate run") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true, StandardErrorEncoding = Encoding.UTF8, WorkingDirectory = Path.GetDirectoryName(exe) };
                psi.EnvironmentVariables["TUNNEL_TOKEN"] = jeton; // jamais dans la ligne de commande, visible des autres programmes
                var p = new Process { StartInfo = psi, EnableRaisingEvents = true };
                var depart = DateTime.UtcNow;
                p.ErrorDataReceived += (s, e) =>
                {
                    if (e.Data == null || tour != no) return;
                    if (e.Data.Contains("Registered tunnel connection")) { relie = true; souci = null; }
                    else if (Regex.IsMatch(e.Data, @"\bERR\b|not valid|error", RegexOptions.IgnoreCase)) souci = Regex.Replace(e.Data, @"^\S+Z\s+\w{3}\s+", "").Replace(jeton, "…");
                };
                p.Exited += (s, e) => Task.Run(async () =>
                {
                    if (tour != no) return;
                    relie = false;
                    int a = (DateTime.UtcNow - depart).TotalMinutes > 5 ? 5 : attente;
                    await Task.Delay(a * 1000);
                    lock (gate) if (tour == no) Lancer(no, jeton, Math.Min(300, a * 2));
                });
                p.Start();
                Lien.Attacher(p); // fermé avec l'application, même si elle s'arrête brutalement
                p.BeginErrorReadLine();
                programme = p;
            }
            catch (Exception ex) { souci = ex.Message; programme = null; jetonEnCours = null; }
        }
        public Dictionary<string, object> Etat(bool jeton)
        {
            bool vivant; lock (gate) { try { vivant = programme != null && !programme.HasExited; } catch { vivant = false; } }
            return new Dictionary<string, object> { { "installe", Programme() != null }, { "jeton", jeton }, { "ecoute", ecoute != null }, { "enCours", vivant }, { "relie", vivant && relie }, { "adresse", "http://127.0.0.1:" + Port }, { "erreur", Erreur ?? souci ?? "" } };
        }
        // Aller-retour complet par le domaine : prouve qu'il mène bien à un PC du cabinet
        public static string Verifier(string domaine)
        {
            string url = "https://" + domaine + "/verif";
#if ESSAI
            url = Environment.GetEnvironmentVariable("LBK_RELAIS_VERIF") ?? url;
#endif
            try
            {
                ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
                var r = (HttpWebRequest)WebRequest.Create(url);
                r.Timeout = 15000; r.AllowAutoRedirect = false; r.UserAgent = "LesBauxKines";
                using (var x = (HttpWebResponse)r.GetResponse()) using (var l = new StreamReader(x.GetResponseStream()))
                {
                    var c = new char[200]; int n = l.Read(c, 0, c.Length);
                    return x.StatusCode == HttpStatusCode.OK && new string(c, 0, n).Contains("\"lbk\":true") ? "" : "L'adresse répond, mais ne mène pas à ce logiciel.";
                }
            }
            catch (WebException ex)
            {
                var x = ex.Response as HttpWebResponse;
                if (ex.Status == WebExceptionStatus.NameResolutionFailure) return "Domaine introuvable.";
                return x == null ? "Pas de réponse : " + ex.Message : (int)x.StatusCode >= 500 ? "Le domaine existe, mais le tunnel n'est pas relié (erreur " + (int)x.StatusCode + ")." : "L'adresse répond, mais ne mène pas à ce logiciel (erreur " + (int)x.StatusCode + ").";
            }
            catch (Exception ex) { return ex.Message; }
        }

        // Le tunnel s'arrête avec l'application : « job » Windows fermé avec elle
        static class Lien
        {
            [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string n);
            [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int c, IntPtr i, uint l);
            [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
            static IntPtr job;
            public static void Attacher(Process p)
            {
                if (job == IntPtr.Zero)
                {
                    job = CreateJobObject(IntPtr.Zero, null);
                    // JOBOBJECT_EXTENDED_LIMIT_INFORMATION (64 bits : 144 octets), LimitFlags à l'octet 16 = KILL_ON_JOB_CLOSE
                    var m = Marshal.AllocHGlobal(144);
                    for (int i = 0; i < 144; i++) Marshal.WriteByte(m, i, 0);
                    Marshal.WriteInt32(m, 16, 0x2000);
                    SetInformationJobObject(job, 9, m, 144);
                    Marshal.FreeHGlobal(m);
                }
                AssignProcessToJobObject(job, p.Handle);
            }
        }
    }
}
