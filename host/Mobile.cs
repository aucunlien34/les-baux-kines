// Application mobile « Les Baux Kinés » (dossier mobile/) : servie par le PC sur le réseau du cabinet,
// sur le même port que la synchronisation entre PC (47812, déjà autorisé dans le pare-feu).
// Le téléphone s'associe en scannant un QR code affiché par le PC (code à usage unique, 10 minutes),
// puis présente son jeton à chaque requête.
//  - GET  /…            : fichiers de l'appli mobile (index.html, app.js…)
//  - POST /api/pair      : association { code, name } → { token }
//  - GET  /api/etat      : contrats et soins à domicile (préparés par l'interface du PC)
//  - POST /api/scan      : pages photographiées (JPEG) → PDF assemblé ici → rangé comme contrat signé
//  - POST /api/agenda    : agenda des rendez-vous (consultation, prise et modification de rendez-vous)
// Le téléphone ne conserve aucun PDF : il n'envoie que les photos, le PDF est créé sur le PC.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace LesBauxKines
{
    class MobilePhone
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string TokenHash { get; set; }
        public string PairedAt { get; set; }
        public string LastSeen { get; set; }
    }

    class MobileServer
    {
        readonly string file, webDir;
        readonly int port;
        readonly object gate = new object();
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        List<MobilePhone> phones;
        string code;
        DateTime codeUntil;
        int codeFails;

        // Liaison directe avec l'appli SMS : sa demande reste ouverte, on y répond dès qu'un SMS est prêt
        long reveilNo = DateTime.UtcNow.Ticks / 10000000;
        TaskCompletionSource<bool> reveil = new TaskCompletionSource<bool>();
        int enAttente;
        DateTime derniereAttente = DateTime.MinValue;
        public int Reveiller()
        {
            TaskCompletionSource<bool> t;
            int n;
            lock (gate) { reveilNo++; t = reveil; reveil = new TaskCompletionSource<bool>(); n = enAttente; }
            Task.Run(() => t.TrySetResult(true));
            return n;
        }
        // L'appli SMS est-elle reliée en ce moment ? (elle se reconnecte en quelques secondes entre deux attentes)
        public bool Reliee() { lock (gate) return enAttente > 0 || (DateTime.UtcNow - derniereAttente).TotalSeconds < 5; }

        public Action<string, object> Emit = delegate { };
        public string NomErreur;
        public string NomReseau;                           // « baux-kines.local » (Mdns.cs), adresse fixe pour le téléphone
        public Func<bool> PcAbsent;                        // un PC associé manque : ce PC peut ne pas connaître un téléphone tout juste associé
        public Func<string, string, Task<string>> OnApi;   // (route, données JSON) → réponse JSON préparée par l'interface

        public MobileServer(string dataDir, string webDir, int port)
        {
            file = Path.Combine(dataDir, "telephones.json");
            this.webDir = webDir;
            this.port = port;
            try { if (File.Exists(file)) phones = json.Deserialize<List<MobilePhone>>(File.ReadAllText(file, Encoding.UTF8)); } catch { }
            if (phones == null) phones = new List<MobilePhone>();
        }

        void Save()
        {
            lock (gate) { try { Fichiers.Ecrire(file, json.Serialize(phones), null); } catch { } }
        }

        // ---------------- Côté PC (Paramètres) ----------------
        // virtuelles : false pour les adresses données aux autres PC (cartes VMware, Hyper-V… inutiles à un téléphone)
        public static List<string> Adresses(bool virtuelles = true)
        {
            string forcees = Environment.GetEnvironmentVariable("LBK_ADRESSES"); // tests
            if (!string.IsNullOrEmpty(forcees)) return forcees.Split(',').ToList();
            var res = new List<KeyValuePair<string, bool>>(); // adresse, carte virtuelle
            try
            {
                foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    string d = (ni.Description + " " + ni.Name).ToLowerInvariant();
                    bool virtuelle = d.Contains("virtual") || d.Contains("vmware") || d.Contains("hyper-v") || d.Contains("vethernet") || d.Contains("bluetooth") || d.Contains("vpn");
                    foreach (var ua in ni.GetIPProperties().UnicastAddresses)
                    {
                        if (ua.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                        string a = ua.Address.ToString();
                        if (a.StartsWith("169.254.") || a.StartsWith("127.")) continue;
                        res.Add(new KeyValuePair<string, bool>(a, virtuelle));
                    }
                }
            }
            catch { }
            // Cartes réelles d'abord, puis réseaux privés habituels (box, Wi-Fi du cabinet)
            return res.Where(x => virtuelles || !x.Value).OrderBy(x => x.Value ? 1 : 0)
                .ThenBy(x => x.Key.StartsWith("192.168.") ? 0 : x.Key.StartsWith("10.") ? 1 : x.Key.StartsWith("172.") ? 2 : 3)
                .Select(x => x.Key).Distinct().ToList();
        }

        public object StartPairing()
        {
            // Code à 5 chiffres, comme pour l'association entre PC (5 essais, 10 minutes)
            var b = new byte[4];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(b);
            code = (BitConverter.ToUInt32(b, 0) % 100000).ToString("D5");
            codeUntil = DateTime.UtcNow.AddMinutes(10);
            codeFails = 0;
            string test = Environment.GetEnvironmentVariable("LBK_DATA_DIR") != null ? "127.0.0.1" : null;
            var adr = test != null ? new List<string> { test } : Adresses();
            var hotes = new List<string>();
            if (!string.IsNullOrEmpty(NomReseau)) hotes.Add(NomReseau);
            hotes.AddRange(adr);
            return new Dictionary<string, object> {
                { "code", code }, { "port", port }, { "nom", NomReseau }, { "nomErreur", NomErreur },
                { "hotes", hotes.Select(h => h + ":" + port).ToArray() },
                { "urls", hotes.Select(h => "http://" + h + ":" + port + "/#pair=" + code).ToArray() },
            };
        }
        public void StopPairing() { code = null; }

        public object List()
        {
            lock (gate) return phones.Select(p => new Dictionary<string, object> { { "id", p.Id }, { "name", p.Name }, { "tokenHash", p.TokenHash }, { "pairedAt", p.PairedAt }, { "lastSeen", p.LastSeen } }).ToArray();
        }

        // Liste des téléphones associés, tenue par l'interface (synchronisée entre les PC du cabinet) :
        // un téléphone associé sur un PC est accepté par tous les PC associés.
        public void SetPhones(System.Collections.IEnumerable liste)
        {
            var nouv = new List<MobilePhone>();
            if (liste != null)
                foreach (object o in liste)
                {
                    var d = o as Dictionary<string, object>;
                    if (d == null) continue;
                    Func<string, string> v = (k) => d.ContainsKey(k) ? d[k] as string : null;
                    if (string.IsNullOrEmpty(v("id")) || string.IsNullOrEmpty(v("tokenHash"))) continue;
                    nouv.Add(new MobilePhone { Id = v("id"), Name = v("name") ?? "Téléphone", TokenHash = v("tokenHash"), PairedAt = v("pairedAt") });
                }
            lock (gate)
            {
                foreach (var p in nouv) { var ancien = phones.FirstOrDefault(x => x.Id == p.Id); if (ancien != null) p.LastSeen = ancien.LastSeen; }
                phones = nouv;
            }
            Save();
        }
        public void Remove(string id)
        {
            lock (gate) phones.RemoveAll(p => p.Id == id);
            Save();
        }

        static string Hash(string s)
        {
            using (var h = SHA256.Create()) return Convert.ToBase64String(h.ComputeHash(Encoding.UTF8.GetBytes(s ?? "")));
        }

        // ---------------- HTTP (le début de la requête, 4 octets, a déjà été lu) ----------------
        public static bool EstHttp(byte[] debut)
        {
            string s = Encoding.ASCII.GetString(debut);
            return s == "GET " || s == "POST" || s == "HEAD" || s == "OPTI";
        }

        // delai(secondes) : temps laissé avant de couper (0 : sans limite) ; liberer : appareil reconnu, ne compte plus parmi les inconnus
        const int CorpsAssociation = 4096, CorpsIgnore = 1024 * 1024;
        MobilePhone Reconnaitre(Dictionary<string, string> hdr)
        {
            string tok;
            return hdr.TryGetValue("X-LBK-Token", out tok) ? ParJeton(tok) : null;
        }
        MobilePhone ParJeton(string tok)
        {
            if (string.IsNullOrEmpty(tok)) return null;
            string h = Hash(tok);
            lock (gate) return phones.FirstOrDefault(p => p.TokenHash == h);
        }

        public async Task Serve(Stream s, byte[] debut, string remote, Action<int> delai, Action liberer)
        {
            // En-têtes : jusqu'à la ligne vide (16 Ko au plus)
            var head = new MemoryStream();
            head.Write(debut, 0, debut.Length);
            var one = new byte[1];
            while (head.Length < 16384)
            {
                int r = await s.ReadAsync(one, 0, 1);
                if (r <= 0) return;
                head.WriteByte(one[0]);
                long n = head.Length;
                if (n >= 4) { var buf = head.GetBuffer(); if (buf[n - 4] == 13 && buf[n - 3] == 10 && buf[n - 2] == 13 && buf[n - 1] == 10) break; }
            }
            var lignes = Encoding.UTF8.GetString(head.ToArray()).Split(new[] { "\r\n" }, StringSplitOptions.None);
            var premiere = lignes[0].Split(' ');
            if (premiere.Length < 2) return;
            string methode = premiere[0], cible = premiere[1];
            var hdr = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var l in lignes.Skip(1)) { int i = l.IndexOf(':'); if (i > 0) hdr[l.Substring(0, i).Trim()] = l.Substring(i + 1).Trim(); }
            string chemin = Uri.UnescapeDataString(cible.Split('?')[0]);
            // Tunnel branché par erreur sur ce port : rien ne sort en clair vers Internet (Relais.cs a son propre port)
            if (hdr.ContainsKey("Cf-Ray") || hdr.ContainsKey("Cf-Connecting-Ip")) { await Repondre(s, 403, "application/json", Err("Adresse du service à corriger dans le tunnel.")); return; }

            // Le jeton est vérifié avant de lire le contenu : un inconnu ne peut rien faire garder en mémoire
            MobilePhone tel = Reconnaitre(hdr);
            if (tel != null) { liberer(); delai(600); }
            byte[] corps = new byte[0];
            string cl;
            if (hdr.TryGetValue("Content-Length", out cl))
            {
                long len;
                if (!long.TryParse(cl, out len) || len < 0 || len > 120L * 1024 * 1024) { await Repondre(s, 413, "application/json", Err("Envoi trop volumineux.")); return; }
                if (tel != null) corps = await LireExact(s, (int)len);
                else if (chemin == "/api/pair")
                {
                    if (len > CorpsAssociation) { await Repondre(s, 413, "application/json", Err("Envoi trop volumineux.")); return; }
                    corps = await LireExact(s, (int)len);
                }
                else await Ignorer(s, Math.Min(len, CorpsIgnore)); // lu sans être gardé, pour que la réponse arrive
            }
            delai(tel != null ? 0 : 300);

            string erreur;
            try
            {
                if (methode == "OPTIONS" || methode == "HEAD") { await Repondre(s, 204, "text/plain", new byte[0]); return; }
                if (!chemin.StartsWith("/api/")) { await Fichier(s, chemin); return; }

                // Appli hébergée sur GitHub : cherche laquelle des adresses du PC répond
                if (chemin == "/api/bonjour") { await Repondre(s, 200, "application/json", Json(new Dictionary<string, object> { { "lbk", true } })); return; }

                if (chemin == "/api/pair" && methode == "POST")
                {
                    var req = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(corps));
                    string c = req.ContainsKey("code") ? req["code"] as string : null;
                    if (code == null || DateTime.UtcNow > codeUntil) { await Repondre(s, 403, "application/json", Err("QR code expiré : sur le PC, cliquez à nouveau sur « Associer un téléphone ».")); return; }
                    if (c != null) c = new string(c.Where(char.IsDigit).ToArray());
                    if (c == null || c != code)
                    {
                        if (++codeFails >= 5) code = null;
                        await Repondre(s, 403, "application/json", Err("Code incorrect.")); return;
                    }
                    var b = new byte[24];
                    using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(b);
                    string token = Convert.ToBase64String(b).Replace('+', '-').Replace('/', '_').TrimEnd('=');
                    string nom = req.ContainsKey("name") && !string.IsNullOrWhiteSpace(req["name"] as string) ? ((string)req["name"]).Trim() : "Téléphone";
                    if (nom.Length > 60) nom = nom.Substring(0, 60);
                    var p = new MobilePhone { Id = Guid.NewGuid().ToString("N"), Name = nom, TokenHash = Hash(token), PairedAt = DateTime.Now.ToString("s"), LastSeen = DateTime.Now.ToString("s") };
                    lock (gate) phones.Add(p);
                    Save();
                    code = null;
                    Emit("mobile:paired", new Dictionary<string, object> { { "id", p.Id }, { "name", p.Name }, { "tokenHash", p.TokenHash }, { "pairedAt", p.PairedAt } });
                    await Repondre(s, 200, "application/json", Json(new Dictionary<string, object> { { "token", token }, { "pc", Environment.MachineName } }));
                    return;
                }

                // Toutes les autres requêtes : téléphone associé
                if (tel == null)
                {
                    await Repondre(s, 401, "application/json", Json(new Dictionary<string, object> {
                        { "err", "Ce téléphone n'est pas (ou plus) associé à ce PC : refaites l'association depuis les Paramètres du PC." }, { "pcAbsent", PcAbsent != null && PcAbsent() } }));
                    return;
                }
                await Requete(s, methode, chemin, corps, tel);
                return;
            }
            catch (Exception ex) { erreur = ex.Message; }
            try { await Repondre(s, 500, "application/json", Err(erreur)); } catch { }
        }

        // Demande déchiffrée venue par le nom de domaine (Relais.cs) : mêmes réponses, sans l'association ni les fichiers
        public HashSet<string> Empreintes() { lock (gate) return new HashSet<string>(phones.Select(p => p.TokenHash)); }
        public async Task<KeyValuePair<int, byte[]>> ParRelais(string methode, string chemin, string jeton, byte[] corps)
        {
            var tel = ParJeton(jeton);
            if (tel == null) return new KeyValuePair<int, byte[]>(401, Err("Ce téléphone n'est plus associé."));
            if (chemin == "/api/bonjour") return new KeyValuePair<int, byte[]>(200, Json(new Dictionary<string, object> { { "lbk", true } }));
            if (chemin != "/api/etat" && chemin != "/api/agenda" && chemin != "/api/scan") return new KeyValuePair<int, byte[]>(404, Err("Requête inconnue."));
            var ms = new MemoryStream();
            try { await Requete(ms, methode, chemin, corps, tel); }
            catch (Exception ex) { return new KeyValuePair<int, byte[]>(500, Err(ex.Message)); }
            var b = ms.ToArray();
            int i = 0; while (!(b[i] == 13 && b[i + 1] == 10 && b[i + 2] == 13 && b[i + 3] == 10)) i++;
            return new KeyValuePair<int, byte[]>(int.Parse(Encoding.ASCII.GetString(b, 9, 3)), b.Skip(i + 4).ToArray());
        }

        // Demande d'un téléphone associé
        async Task Requete(Stream s, string methode, string chemin, byte[] corps, MobilePhone tel)
        {
                tel.LastSeen = DateTime.Now.ToString("s");
                if (OnApi == null) { await Repondre(s, 503, "application/json", Err("Application PC pas encore prête.")); return; }

                if (chemin == "/api/attendre" && methode == "POST")
                {
                    var req = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(corps)) ?? new Dictionary<string, object>();
                    long vu = req.ContainsKey("n") ? Convert.ToInt64(req["n"]) : 0;
                    int sec = req.ContainsKey("s") ? Math.Max(1, Math.Min(280, Convert.ToInt32(req["s"]))) : 60;
                    Task attente = null;
                    lock (gate) { if (vu == reveilNo) { attente = reveil.Task; enAttente++; } derniereAttente = DateTime.UtcNow; }
                    if (attente != null)
                    {
                        // Téléphone parti sans prévenir : la lecture se termine, inutile d'attendre la fin du délai
                        var parti = s.ReadAsync(new byte[1], 0, 1);
                        try { await Task.WhenAny(attente, parti, Task.Delay(sec * 1000)); }
                        finally { lock (gate) { enAttente--; derniereAttente = parti.IsCompleted ? DateTime.MinValue : DateTime.UtcNow; } }
                        var _ = parti.ContinueWith(x => { var e = x.Exception; });
                        if (parti.IsCompleted) return;
                    }
                    long no; lock (gate) no = reveilNo;
                    await Repondre(s, 200, "application/json", Json(new Dictionary<string, object> { { "n", no } }));
                    return;
                }
                if (chemin == "/api/etat")
                {
                    var hotes = Adresses();
                    if (!string.IsNullOrEmpty(NomReseau)) hotes.Add(NomReseau);
                    string r = await OnApi("etat", json.Serialize(new Dictionary<string, object> { { "telephone", tel.Name }, { "telephoneId", tel.Id }, { "hotes", hotes.Select(h => h + ":" + port).ToArray() } }));
                    await Repondre(s, 200, "application/json", Encoding.UTF8.GetBytes(r));
                    return;
                }
                if (chemin == "/api/agenda" && methode == "POST")
                {
                    var req = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(corps)) ?? new Dictionary<string, object>();
                    req["telephone"] = tel.Name;
                    req["telephoneId"] = tel.Id;
                    req["pcAdresses"] = string.Join(",", Adresses().Select(a => a + ":" + port));
                    string r = await OnApi("agenda", json.Serialize(req));
                    await Repondre(s, 200, "application/json", Encoding.UTF8.GetBytes(r));
                    return;
                }
                if (chemin == "/api/scan" && methode == "POST")
                {
                    var req = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(corps));
                    var pages = new List<byte[]>();
                    var en = req.ContainsKey("pages") ? req["pages"] as System.Collections.IEnumerable : null;
                    if (en != null) foreach (object o in en) { string b64 = o as string; if (!string.IsNullOrEmpty(b64)) pages.Add(Convert.FromBase64String(b64.Substring(b64.IndexOf(',') + 1))); }
                    if (pages.Count == 0) { await Repondre(s, 400, "application/json", Err("Aucune page reçue.")); return; }
                    string tmp = Path.Combine(Path.GetTempPath(), "lbk-scan-" + Guid.NewGuid().ToString("N") + ".pdf");
                    File.WriteAllBytes(tmp, JpegsEnPdf(pages));
                    try
                    {
                        string r = await OnApi("scan", json.Serialize(new Dictionary<string, object> {
                            { "contratId", req.ContainsKey("contratId") ? req["contratId"] : null },
                            { "bureau", req.ContainsKey("bureau") && Convert.ToBoolean(req["bureau"]) },
                            { "pc", req.ContainsKey("pc") ? req["pc"] : null }, { "nom", req.ContainsKey("nom") ? req["nom"] : null },
                            { "remplacer", req.ContainsKey("remplacer") && Convert.ToBoolean(req["remplacer"]) },
                            { "tmp", tmp }, { "pages", pages.Count }, { "telephone", tel.Name }, { "telephoneId", tel.Id } }));
                        await Repondre(s, 200, "application/json", Encoding.UTF8.GetBytes(r));
                    }
                    finally { try { File.Delete(tmp); } catch { } }
                    return;
                }
                await Repondre(s, 404, "application/json", Err("Requête inconnue."));
        }

        byte[] Json(object o) { return Encoding.UTF8.GetBytes(json.Serialize(o)); }
        byte[] Err(string m) { return Json(new Dictionary<string, object> { { "err", m } }); }

        static readonly Dictionary<string, string> Types = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
            { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
            { ".png", "image/png" }, { ".svg", "image/svg+xml" }, { ".webmanifest", "application/manifest+json" }, { ".json", "application/json" },
            { ".apk", "application/vnd.android.package-archive" },
        };

        async Task Fichier(Stream s, string chemin)
        {
            string nom = chemin.TrimStart('/');
            if (nom == "") nom = "index.html";
            string ext = Path.GetExtension(nom);
            // Uniquement les fichiers du dossier mobile/ (pas de sous-dossier, pas de « .. »)
            if (nom.Any(ch => !(char.IsLetterOrDigit(ch) || ch == '.' || ch == '-' || ch == '_')) || nom.Contains("..") || !Types.ContainsKey(ext))
            { await Repondre(s, 404, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Introuvable")); return; }
            string f = Path.Combine(webDir, nom);
            if (!File.Exists(f)) { await Repondre(s, 404, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Introuvable")); return; }
            await Repondre(s, 200, Types[ext], File.ReadAllBytes(f));
        }

        // Appli mobile hébergée sur GitHub Pages : seul site autorisé à appeler ce PC (le jeton du téléphone reste exigé)
        const string Site = "https://aucunlien34.github.io";
        internal static async Task Repondre(Stream s, int status, string type, byte[] body)
        {
            string txt = status == 200 ? "OK" : status == 204 ? "No Content" : status == 401 ? "Unauthorized" : status == 403 ? "Forbidden" : status == 404 ? "Not Found" : status == 413 ? "Payload Too Large" : "Error";
            var h = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + " " + txt + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.Length +
                "\r\nAccess-Control-Allow-Origin: " + Site + "\r\nAccess-Control-Allow-Headers: Content-Type, X-LBK-Token\r\nAccess-Control-Allow-Methods: GET, POST\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Max-Age: 7200\r\nVary: Origin\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n");
            await s.WriteAsync(h, 0, h.Length);
            if (body.Length > 0) await s.WriteAsync(body, 0, body.Length);
            await s.FlushAsync();
        }

        static async Task Ignorer(Stream s, long n)
        {
            var buf = new byte[16384];
            while (n > 0) { int r = await s.ReadAsync(buf, 0, (int)Math.Min(buf.Length, n)); if (r <= 0) return; n -= r; }
        }

        static async Task<byte[]> LireExact(Stream s, int n)
        {
            var buf = new byte[n];
            int off = 0;
            while (off < n)
            {
                int r = await s.ReadAsync(buf, off, n - off);
                if (r <= 0) throw new IOException("Connexion interrompue.");
                off += r;
            }
            return buf;
        }

        // ---------------- PDF : une page par photo (JPEG intégré tel quel), largeur A4 ----------------
        static void TailleJpeg(byte[] j, out int w, out int h, out int comp)
        {
            w = h = 0; comp = 3;
            if (j.Length < 4 || j[0] != 0xFF || j[1] != 0xD8) throw new Exception("Image non JPEG.");
            int i = 2;
            while (i + 9 < j.Length)
            {
                if (j[i] != 0xFF) { i++; continue; }
                byte m = j[i + 1];
                if (m == 0xFF) { i++; continue; }
                if (m == 0xD8 || m == 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
                int len = (j[i + 2] << 8) | j[i + 3];
                if (m >= 0xC0 && m <= 0xCF && m != 0xC4 && m != 0xC8 && m != 0xCC)
                {
                    h = (j[i + 5] << 8) | j[i + 6];
                    w = (j[i + 7] << 8) | j[i + 8];
                    comp = j[i + 9];
                    return;
                }
                i += 2 + len;
            }
            throw new Exception("Image JPEG illisible.");
        }

        public static byte[] JpegsEnPdf(List<byte[]> jpegs)
        {
            var ms = new MemoryStream();
            var offsets = new List<long>();
            Action<string> w = (t) => { var b = Encoding.ASCII.GetBytes(t); ms.Write(b, 0, b.Length); };
            Func<string> obj = () => { offsets.Add(ms.Position); return offsets.Count + " 0 obj\n"; };
            var inv = System.Globalization.CultureInfo.InvariantCulture;
            w("%PDF-1.4\n%âã\n");
            int n = jpegs.Count;
            // 1 : catalogue, 2 : pages, puis 3 objets par page (page, contenu, image)
            w(obj() + "<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
            w(obj() + "<< /Type /Pages /Count " + n + " /Kids [" + string.Join(" ", Enumerable.Range(0, n).Select(k => (3 + 3 * k) + " 0 R")) + "] >>\nendobj\n");
            for (int k = 0; k < n; k++)
            {
                int iw, ih, comp;
                TailleJpeg(jpegs[k], out iw, out ih, out comp);
                double W = iw > ih ? 842 : 595, H = Math.Round(W * ih / iw, 2);
                string ws = W.ToString(inv), hs = H.ToString(inv);
                int page = 3 + 3 * k;
                w(obj() + "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + ws + " " + hs + "] /Resources << /XObject << /Im0 " + (page + 2) + " 0 R >> >> /Contents " + (page + 1) + " 0 R >>\nendobj\n");
                string cont = "q " + ws + " 0 0 " + hs + " 0 0 cm /Im0 Do Q";
                w(obj() + "<< /Length " + cont.Length + " >>\nstream\n" + cont + "\nendstream\nendobj\n");
                w(obj() + "<< /Type /XObject /Subtype /Image /Width " + iw + " /Height " + ih + " /ColorSpace " + (comp == 1 ? "/DeviceGray" : comp == 4 ? "/DeviceCMYK" : "/DeviceRGB") +
                  " /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpegs[k].Length + " >>\nstream\n");
                ms.Write(jpegs[k], 0, jpegs[k].Length);
                w("\nendstream\nendobj\n");
            }
            long xref = ms.Position;
            w("xref\n0 " + (offsets.Count + 1) + "\n0000000000 65535 f \n");
            foreach (long o in offsets) w(o.ToString("D10") + " 00000 n \n");
            w("trailer\n<< /Size " + (offsets.Count + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
            return ms.ToArray();
        }
    }
}
