// Synchronisation directe entre les PC du cabinet, sur le réseau local (sans dossier partagé ni identifiants Windows).
//  - Découverte : annonce UDP (diffusion) toutes les 60 s et au démarrage, port 47811.
//  - Échanges : TCP port 47812, une requête par connexion (trames préfixées par leur longueur).
//  - Association : échange de clés ECDH P-256 + preuve du code à 5 chiffres des deux côtés
//    (un intrus n'a droit qu'à 5 essais, puis le code est annulé). Clé commune enregistrée des deux côtés.
//  - Synchronisation : données chiffrées (AES-256-CBC + HMAC-SHA256) avec la clé de l'association.
// La fusion des données est faite par l'interface (sync.js) ; l'hôte ne fait que transporter.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace LesBauxKines
{
    class LanPeer
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string Key { get; set; }
        public string Addr { get; set; }
        public int Port { get; set; }
        public string PairedAt { get; set; }
    }

    class LanConfig
    {
        public string Id { get; set; }
        public List<LanPeer> Peers { get; set; }
    }

    class LanSeen
    {
        public string Id, Name, Addr;
        public int Port;
        public DateTime At;
    }

    class LanPending
    {
        public byte[] Shared;
        public string Nonce, Name, Addr;
        public int Port;
        public DateTime At;
    }

    class Lan
    {
        const string Proto = "LBK1";
        readonly string file;
        readonly bool test;
        readonly int tcpPort, udpPort;
        readonly List<IPEndPoint> testAnnounce = new List<IPEndPoint>();
        readonly object gate = new object();
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        readonly Dictionary<string, LanSeen> seen = new Dictionary<string, LanSeen>();
        readonly Dictionary<string, LanPending> pending = new Dictionary<string, LanPending>();
        LanConfig cfg;
        TcpListener tcp;
        UdpClient udp;
        Timer announceTimer, presenceTimer;
        string pin;
        DateTime pinUntil;
        int pinFails;

        public readonly string Name = Environment.MachineName;
        public string ListenError;
        public bool ListenBusy;                                         // port déjà occupé (reste d'une ancienne instance)
        public Action<string, object> Emit = delegate { };              // évènement vers l'interface
        public Func<string, Task<string>> OnIncoming;                   // données reçues → données fusionnées
        public Func<string, string> OnMail;                              // e-mail confié par un PC associé → résultat de l'envoi
        public Func<string, Task<string>> OnSms;                         // demande d'un PC associé pour le téléphone des SMS relié ici
        public Func<string, Task<string>> OnCompte;                      // compte d'envoi des e-mails reçu d'un PC associé
        readonly Queue<string> mailsVus = new Queue<string>();           // références déjà traitées : une demande répétée n'envoie rien
        public Func<string, string> OnFichier;                           // fichier reçu d'un PC associé → réponse
        public int TcpPort { get { return tcpPort; } }
        public MobileServer Mobile;                                     // appli mobile (requêtes HTTP sur le même port)

        public Lan(string dataDir, bool test)
        {
            this.test = test;
            file = Path.Combine(dataDir, "reseau.json");
            tcpPort = EnvInt("LBK_LAN_TCP", 47812);
            udpPort = EnvInt("LBK_LAN_UDP", 47811);
            string ann = Environment.GetEnvironmentVariable("LBK_LAN_ANNOUNCE"); // tests : « 127.0.0.1:47911,… »
            if (ann != null)
                foreach (string s in ann.Split(','))
                {
                    var p = s.Trim().Split(':');
                    if (p.Length == 2) testAnnounce.Add(new IPEndPoint(IPAddress.Parse(p[0]), int.Parse(p[1])));
                }
            Load();
        }

        static int EnvInt(string name, int def)
        {
            int v;
            return int.TryParse(Environment.GetEnvironmentVariable(name), out v) ? v : def;
        }

        // ---------------- Configuration (propre à ce PC) ----------------
        void Load()
        {
            try { if (File.Exists(file)) cfg = json.Deserialize<LanConfig>(File.ReadAllText(file, Encoding.UTF8)); }
            catch { cfg = null; }
            bool aEcrire = cfg == null;
            if (cfg == null) cfg = new LanConfig();
            if (string.IsNullOrEmpty(cfg.Id)) { cfg.Id = Guid.NewGuid().ToString("N"); aEcrire = true; }
            if (cfg.Peers == null) { cfg.Peers = new List<LanPeer>(); aEcrire = true; }
            if (aEcrire) Save(); // un fichier déjà correct n'est pas réécrit au démarrage
        }

        void Save()
        {
            lock (gate)
            {
                // Un échec d'écriture ne doit jamais arrêter l'application : la configuration reste en mémoire
                // et sera réécrite au prochain enregistrement.
                try { Fichiers.Ecrire(file, json.Serialize(cfg), null); }
                catch { }
            }
        }

        LanPeer Peer(string id)
        {
            lock (gate) return cfg.Peers.FirstOrDefault(p => p.Id == id);
        }

        // ---------------- Démarrage : écoute TCP + UDP, annonces ----------------
        [System.Runtime.InteropServices.DllImport("kernel32.dll", SetLastError = true)]
        static extern bool SetHandleInformation(IntPtr hObject, uint dwMask, uint dwFlags);

        // Les sockets ne doivent pas être hérités par les programmes lancés par l'appli (mise à jour,
        // relance) : sinon le port reste occupé par un autre processus et la nouvelle version ne peut plus écouter.
        static void NonHeritable(Socket s)
        {
            try { SetHandleInformation(s.Handle, 1 /* HANDLE_FLAG_INHERIT */, 0); } catch { }
        }

        IPAddress BindAddr { get { return test ? IPAddress.Loopback : IPAddress.Any; } } // en test : seulement en local
        Timer retryTimer;
        volatile bool stopped;

        public void Start()
        {
            if (!StartTcp())
            {
                // Port encore occupé (ancienne version en cours de fermeture…) : nouvel essai toutes les 5 s
                retryTimer = new Timer(_ =>
                {
                    if (stopped || tcp != null) return;
                    if (StartTcp()) { var t = retryTimer; if (t != null) t.Dispose(); Announce(true); }
                }, null, 5000, 5000);
            }
            try
            {
                udp = new UdpClient();
                NonHeritable(udp.Client);
                udp.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true);
                udp.EnableBroadcast = true;
                udp.Client.Bind(new IPEndPoint(BindAddr, udpPort));
                Task.Run(() => UdpLoop());
            }
            catch (Exception ex) { if (ListenError == null) ListenError = "Découverte réseau impossible : " + ex.Message; }
            announceTimer = new Timer(_ => Announce(false), null, 500, 60000);
            presenceDepuis = presenceTic = DateTime.UtcNow;
            presenceTimer = new Timer(_ => { var x = Presence(); }, null, 2000, PresencePas);
            menageTimer = new Timer(_ => Menage(), null, 60000, 6 * 3600000);
        }

        // Ménage : fichiers provisoires laissés par une réception ou un scan interrompus (PC éteint, appli fermée
        // en plein transfert) : « ~lbk-xxxx.part » cachés sur le Bureau, « lbk-scan-xxxx.pdf » dans le dossier temporaire.
        // Effacés au bout de 24 h, sauf s'ils sont encore ouverts (transfert en cours).
        Timer menageTimer;
        public void Menage()
        {
            var cibles = new List<string>();
            try { string d = DossierReception != null ? DossierReception() : null; if (d != null && Directory.Exists(d)) cibles.AddRange(Directory.GetFiles(d, "~lbk-*.part")); } catch { }
            try { cibles.AddRange(Directory.GetFiles(Path.GetTempPath(), "lbk-scan-*.pdf")); } catch { }
            foreach (string f in cibles)
            {
                try
                {
                    if ((DateTime.UtcNow - File.GetLastWriteTimeUtc(f)).TotalHours < 24) continue;
                    using (new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.None)) { }
                    File.SetAttributes(f, FileAttributes.Normal);
                    File.Delete(f);
                }
                catch { }
            }
        }

        bool StartTcp()
        {
            lock (gate)
            {
                if (tcp != null) return true;
                TcpListener l = null;
                try
                {
                    l = new TcpListener(BindAddr, tcpPort);
                    l.ExclusiveAddressUse = true;
                    NonHeritable(l.Server);
                    l.Start();
                    tcp = l;
                    ListenError = null;
                    ListenBusy = false;
                    Task.Run(() => AcceptLoop());
                    return true;
                }
                catch (Exception ex)
                {
                    try { if (l != null) l.Stop(); } catch { }
                    var se = ex as SocketException;
                    ListenBusy = se != null && (se.SocketErrorCode == SocketError.AddressAlreadyInUse || se.SocketErrorCode == SocketError.AccessDenied);
                    ListenError = ListenBusy ? "Le port " + tcpPort + " est déjà occupé" : "Écoute impossible sur le port " + tcpPort + " : " + ex.Message;
                    return false;
                }
            }
        }

        // ---------------- Présence des PC associés ----------------
        // Chaque PC associé est interrogé toutes les 15 s (/api/bonjour, connu de toutes les versions). Sans nouvelle depuis 45 s :
        // « absent ». L'interface n'affiche rien tant que tous répondent.
        const int PresencePas = 15000, PresenceMax = 45;
        DateTime presenceDepuis, presenceTic;
        int presenceEnCours;
        string absentsVus = "";
        readonly HashSet<string> absents = new HashSet<string>();
        readonly Dictionary<string, DateTime> fermes = new Dictionary<string, DateTime>(); // fermés normalement (« BYE »)
        // Dès 20 s de silence : un téléphone peut basculer avant que l'absence soit affichée
        public bool UnAbsent { get { lock (gate) return cfg.Peers.Any(p => { LanSeen s; return fermes.ContainsKey(p.Id) || !seen.TryGetValue(p.Id, out s) || (DateTime.UtcNow - s.At).TotalSeconds > 20; }); } }

        static async Task<bool> Bonjour(string addr, int port)
        {
            using (var c = new TcpClient())
            {
                try
                {
                    var conn = c.ConnectAsync(addr, port);
                    if (await Task.WhenAny(conn, Task.Delay(4000)) != conn) { var _ = conn.ContinueWith(x => { var e = x.Exception; }); return false; }
                    await conn;
                    var s = c.GetStream();
                    var q = Encoding.ASCII.GetBytes("GET /api/bonjour HTTP/1.1\r\nHost: " + addr + "\r\nConnection: close\r\n\r\n");
                    await s.WriteAsync(q, 0, q.Length);
                    var lecture = Task.Run(async () =>
                    {
                        var b = new byte[2048]; int n = 0, r;
                        while (n < b.Length && (r = await s.ReadAsync(b, n, b.Length - n)) > 0) n += r;
                        return Encoding.ASCII.GetString(b, 0, n);
                    });
                    if (await Task.WhenAny(lecture, Task.Delay(4000)) != lecture) { var _ = lecture.ContinueWith(x => { var e = x.Exception; }); return false; }
                    return (await lecture).Contains("\"lbk\"");
                }
                catch { return false; }
            }
        }

        async Task Presence()
        {
            if (stopped || Interlocked.Exchange(ref presenceEnCours, 1) == 1) return;
            try
            {
                List<LanPeer> l;
                lock (gate)
                {
                    // Sortie de veille : le silence vient de ce PC, on repart de zéro
                    if ((DateTime.UtcNow - presenceTic).TotalSeconds > 60) presenceDepuis = DateTime.UtcNow;
                    presenceTic = DateTime.UtcNow;
                    l = cfg.Peers.ToList();
                }
                await Task.WhenAll(l.Select(async p =>
                {
                    string addr = p.Addr; int port = p.Port;
                    lock (gate) { LanSeen s; if (seen.TryGetValue(p.Id, out s)) { addr = s.Addr; port = s.Port; } }
                    if (string.IsNullOrEmpty(addr)) return;
                    if (await Bonjour(addr, port == 0 ? 47812 : port)) lock (gate) { Vu(p, addr, port); fermes.Remove(p.Id); }
                }));
                var retours = new List<LanPeer>();
                bool change;
                lock (gate)
                {
                    foreach (var p in cfg.Peers)
                    {
                        LanSeen s;
                        DateTime vu = seen.TryGetValue(p.Id, out s) && s.At > presenceDepuis ? s.At : presenceDepuis;
                        bool absent = (DateTime.UtcNow - vu).TotalSeconds > PresenceMax;
                        if (absent) absents.Add(p.Id); else if (absents.Remove(p.Id)) retours.Add(p);
                    }
                    absents.RemoveWhere(id => !cfg.Peers.Any(p => p.Id == id));
                    string k = string.Join(",", absents.OrderBy(x => x));
                    change = k != absentsVus;
                    absentsVus = k;
                }
                if (change) Emit("lan:presence", new Dictionary<string, object> { { "absents", absentsVus } });
                foreach (var p in retours) Emit("lan:hello", new Dictionary<string, object> { { "id", p.Id }, { "name", p.Name } });
            }
            catch { }
            finally { Interlocked.Exchange(ref presenceEnCours, 0); }
        }

        // Fermeture de l'appli : libère les ports avant une éventuelle relance
        public void Stop()
        {
            if (!stopped) Dire("BYE");
            stopped = true;
            try { if (presenceTimer != null) presenceTimer.Dispose(); } catch { }
            try { if (retryTimer != null) retryTimer.Dispose(); } catch { }
            try { if (announceTimer != null) announceTimer.Dispose(); } catch { }
            try { if (menageTimer != null) menageTimer.Dispose(); } catch { }
            try { if (tcp != null) tcp.Stop(); } catch { }
            try { if (udp != null) udp.Close(); } catch { }
        }

        // Annonce : « LBK1|HELLO|id|nom|portTCP » ; « QUERY » demande aux autres de s'annoncer ; « BYE » : fermeture normale
        public void Announce(bool query) { Dire(query ? "QUERY" : "HELLO"); }
        void Dire(string quoi)
        {
            if (udp == null) return;
            byte[] msg = Encoding.UTF8.GetBytes(Proto + "|" + quoi + "|" + cfg.Id + "|" + Name.Replace("|", " ") + "|" + tcpPort);
            foreach (var ep in Targets())
            {
                try { udp.Send(msg, msg.Length, ep); } catch { }
            }
        }

        IEnumerable<IPEndPoint> Targets()
        {
            if (testAnnounce.Count > 0) { foreach (var t in testAnnounce) yield return t; yield break; }
            yield return new IPEndPoint(IPAddress.Broadcast, udpPort);
            // Diffusion dirigée sur chaque réseau local (certaines box ignorent 255.255.255.255)
            var list = new List<IPEndPoint>();
            try
            {
                foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    foreach (var ua in ni.GetIPProperties().UnicastAddresses)
                    {
                        if (ua.Address.AddressFamily != AddressFamily.InterNetwork || ua.IPv4Mask == null) continue;
                        byte[] a = ua.Address.GetAddressBytes(), m = ua.IPv4Mask.GetAddressBytes(), b = new byte[4];
                        for (int i = 0; i < 4; i++) b[i] = (byte)(a[i] | ~m[i]);
                        list.Add(new IPEndPoint(new IPAddress(b), udpPort));
                    }
                }
            }
            catch { }
            // Envoi direct à la dernière adresse connue de chaque PC associé (si les diffusions sont filtrées)
            lock (gate)
                foreach (var p in cfg.Peers)
                {
                    IPAddress ip;
                    if (!string.IsNullOrEmpty(p.Addr) && IPAddress.TryParse(p.Addr, out ip)) list.Add(new IPEndPoint(ip, udpPort));
                }
            foreach (var ep in list) yield return ep;
        }

        // Un échange TCP réussi vaut une annonce : le PC est en ligne
        void Vu(LanPeer peer, string addr, int port)
        {
            lock (gate) seen[peer.Id] = new LanSeen { Id = peer.Id, Name = peer.Name, Addr = addr, Port = port, At = DateTime.UtcNow };
        }

        async Task UdpLoop()
        {
            while (true)
            {
                UdpReceiveResult r = default(UdpReceiveResult);
                bool fail = false;
                try { r = await udp.ReceiveAsync(); }
                catch (ObjectDisposedException) { return; }
                catch { fail = true; }
                if (fail) { await Task.Delay(1000); continue; }
                try
                {
                    var p = Encoding.UTF8.GetString(r.Buffer).Split('|');
                    if (p.Length < 5 || p[0] != Proto || p[2] == cfg.Id) continue;
                    string addr = r.RemoteEndPoint.Address.ToString();
                    int port = int.Parse(p[4]);
                    if (p[1] == "BYE")
                    {
                        // Affiché seulement s'il ne revient pas (une mise à jour ferme et rouvre l'appli)
                        bool associe;
                        lock (gate) { associe = cfg.Peers.Any(x => x.Id == p[2]); LanSeen v; if (associe && seen.TryGetValue(p[2], out v)) fermes[p[2]] = DateTime.UtcNow; }
                        continue;
                    }
                    bool nouveau;
                    if (p[2].Length > 64) continue;
                    if (p[3].Length > 60) p[3] = p[3].Substring(0, 60);
                    lock (gate)
                    {
                        LanSeen s;
                        // Annonces en masse d'inconnus : 50 PC non associés retenus au plus
                        if (!seen.ContainsKey(p[2]) && !cfg.Peers.Any(x => x.Id == p[2]) && seen.Count >= 50)
                        {
                            foreach (var v in seen.Values.Where(x => (DateTime.UtcNow - x.At).TotalSeconds > 150 && !cfg.Peers.Any(y => y.Id == x.Id)).ToList()) seen.Remove(v.Id);
                            if (seen.Count >= 50) continue;
                        }
                        fermes.Remove(p[2]);
                        nouveau = !seen.TryGetValue(p[2], out s) || (DateTime.UtcNow - s.At).TotalSeconds > 150 || s.Addr != addr;
                        seen[p[2]] = new LanSeen { Id = p[2], Name = p[3], Addr = addr, Port = port, At = DateTime.UtcNow };
                    }
                    if (p[1] == "QUERY") Announce(false);
                    var peer = Peer(p[2]);
                    if (peer != null)
                    {
                        if (peer.Addr != addr || peer.Port != port) { peer.Addr = addr; peer.Port = port; Save(); }
                        if (nouveau) Emit("lan:hello", new Dictionary<string, object> { { "id", peer.Id }, { "name", peer.Name } });
                    }
                }
                catch { }
            }
        }

        // ---------------- État (pour l'écran Paramètres) ----------------
        public object Status()
        {
            var peers = new List<object>();
            var others = new List<object>();
            lock (gate)
            {
                foreach (var p in cfg.Peers)
                {
                    LanSeen s;
                    bool online = seen.TryGetValue(p.Id, out s) && (DateTime.UtcNow - s.At).TotalSeconds < 150 && !absents.Contains(p.Id);
                    DateTime parti;
                    bool ferme = fermes.TryGetValue(p.Id, out parti);
                    peers.Add(new Dictionary<string, object> { { "id", p.Id }, { "name", p.Name }, { "addr", p.Addr ?? "" }, { "online", online }, { "pairedAt", p.PairedAt ?? "" }, { "seenAt", s != null ? s.At.ToLocalTime().ToString("s") : "" }, { "absent", absents.Contains(p.Id) }, { "fermeA", ferme ? parti.ToLocalTime().ToString("s") : "" } });
                }
                foreach (var s in seen.Values)
                {
                    if ((DateTime.UtcNow - s.At).TotalSeconds > 150 || cfg.Peers.Any(p => p.Id == s.Id)) continue;
                    others.Add(new Dictionary<string, object> { { "id", s.Id }, { "name", s.Name }, { "addr", s.Addr }, { "port", s.Port } });
                }
            }
            bool pairing = pin != null && DateTime.UtcNow < pinUntil;
            return new Dictionary<string, object> {
                { "id", cfg.Id }, { "name", Name }, { "port", tcpPort }, { "addresses", LocalAddresses() }, { "hotes", MobileServer.Adresses(false).Select(a => a + ":" + tcpPort).ToArray() },
                { "listenError", ListenError ?? "" }, { "listenBusy", ListenBusy }, { "tcpPort", tcpPort }, { "udpPort", udpPort }, { "peers", peers }, { "others", others },
                { "pin", pairing ? pin : "" },
            };
        }

        static List<string> LocalAddresses()
        {
            var r = new List<string>();
            try
            {
                foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    foreach (var ua in ni.GetIPProperties().UnicastAddresses)
                        if (ua.Address.AddressFamily == AddressFamily.InterNetwork) r.Add(ua.Address.ToString());
                }
            }
            catch { }
            return r;
        }

        // ---------------- Association ----------------
        public string StartPairing()
        {
            var b = new byte[4];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(b);
            pin = (BitConverter.ToUInt32(b, 0) % 100000).ToString("D5");
            pinUntil = DateTime.UtcNow.AddMinutes(10);
            pinFails = 0;
            Announce(true);
            return pin;
        }

        public void StopPairing() { pin = null; }

        public void Unpair(string id)
        {
            lock (gate) { cfg.Peers.RemoveAll(p => p.Id == id); absents.Remove(id); fermes.Remove(id); absentsVus = string.Join(",", absents.OrderBy(x => x)); }
            Save();
        }

        static byte[] EcdhShared(ECDiffieHellmanCng ecdh, string otherPub)
        {
            using (var k = ECDiffieHellmanCngPublicKey.FromByteArray(Convert.FromBase64String(otherPub), CngKeyBlobFormat.EccPublicBlob))
                return ecdh.DeriveKeyMaterial(k);
        }

        static ECDiffieHellmanCng NewEcdh()
        {
            var e = new ECDiffieHellmanCng(256);
            e.KeyDerivationFunction = ECDiffieHellmanKeyDerivationFunction.Hash;
            e.HashAlgorithm = CngAlgorithm.Sha256;
            return e;
        }

        static string Proof(byte[] shared, string role, string code, string nonce)
        {
            return Convert.ToBase64String(Hmac(shared, Encoding.UTF8.GetBytes(role + "|" + code + "|" + nonce)));
        }

        // Côté « PC qui saisit le code »
        public async Task<object> Pair(string addr, int port, string code)
        {
            code = (code ?? "").Trim();
            if (code.Length != 5 || !code.All(char.IsDigit)) throw new Exception("Le code doit comporter 5 chiffres.");
            using (var ecdh = NewEcdh())
            {
                string pub = Convert.ToBase64String(ecdh.PublicKey.ToByteArray());
                var r1 = await Request(addr, port, new Dictionary<string, object> { { "t", "pair1" }, { "id", cfg.Id }, { "name", Name }, { "pub", pub }, { "port", tcpPort } }, 8000);
                byte[] shared = EcdhShared(ecdh, (string)r1["pub"]);
                string nonce = (string)r1["nonce"];
                var r2 = await Request(addr, port, new Dictionary<string, object> { { "t", "pair2" }, { "id", cfg.Id }, { "proof", Proof(shared, "client", code, nonce) } }, 8000);
                if (!FixedEquals((string)r2["proof"], Proof(shared, "server", code, nonce)))
                    throw new Exception("Réponse de l'autre PC invalide : association refusée.");
                var peer = new LanPeer {
                    Id = (string)r1["id"], Name = (string)r1["name"], Addr = addr, Port = port, PairedAt = DateTime.Now.ToString("s"),
                    Key = Convert.ToBase64String(Hmac(shared, Encoding.UTF8.GetBytes("cle|" + code + "|" + nonce))),
                };
                lock (gate) { cfg.Peers.RemoveAll(p => p.Id == peer.Id); cfg.Peers.Add(peer); }
                Save();
                return new Dictionary<string, object> { { "id", peer.Id }, { "name", peer.Name } };
            }
        }

        // ---------------- Synchronisation (côté demandeur) ----------------
        public Task<string> SyncWith(string peerId, string payload) { return EnvoyerChiffre(peerId, "sync", payload); }

        // Fichier (document scanné par le téléphone) déposé sur le Bureau d'un PC associé
        public Task<string> EnvoyerFichier(string peerId, string payload) { return EnvoyerChiffre(peerId, "fichier", payload); }

        // E-mail à envoyer par ce PC associé, et compte d'envoi (avec son mot de passe) à recopier
        public Task<string> ConfierMail(string peerId, string payload) { return EnvoyerChiffre(peerId, "mail", payload); }
        public Task<string> EnvoyerCompte(string peerId, string payload) { return EnvoyerChiffre(peerId, "compte", payload); }

        // SMS : téléphone du cabinet relié à ce PC associé (état, test, nettoyage)
        public Task<string> DemanderSms(string peerId, string payload) { return EnvoyerChiffre(peerId, "sms", payload); }

        async Task<string> EnvoyerChiffre(string peerId, string type, string payload)
        {
            var peer = Peer(peerId);
            if (peer == null) throw new Exception("PC non associé.");
            var addrs = new List<Tuple<string, int>>();
            lock (gate)
            {
                LanSeen s;
                if (seen.TryGetValue(peerId, out s)) addrs.Add(Tuple.Create(s.Addr, s.Port));
            }
            if (!string.IsNullOrEmpty(peer.Addr) && !addrs.Any(a => a.Item1 == peer.Addr && a.Item2 == peer.Port))
                addrs.Add(Tuple.Create(peer.Addr, peer.Port == 0 ? 47812 : peer.Port));
            if (addrs.Count == 0) throw new Exception(peer.Name + " n'a pas encore été vu sur le réseau.");
            Exception last = null;
            foreach (var a in addrs)
            {
                try
                {
                    byte[] key = Convert.FromBase64String(peer.Key);
                    var req = Seal(key, payload);
                    req["t"] = type; req["id"] = cfg.Id;
                    var r = await Request(a.Item1, a.Item2, req, type == "fichier" ? 120000 : 60000);
                    string res = Open(key, r);
                    if (peer.Addr != a.Item1 || peer.Port != a.Item2) { peer.Addr = a.Item1; peer.Port = a.Item2; Save(); }
                    Vu(peer, a.Item1, a.Item2);
                    return res;
                }
                catch (Exception ex)
                {
                    last = ex;
                    // E-mail : la demande a pu être reçue, pas de second essai par une autre adresse
                    if (type == "mail" && !(ex is SocketException) && !ex.Message.StartsWith("pas de réponse")) throw new Exception(peer.Name + " n'a pas confirmé l'envoi (" + ex.Message + ")");
                }
            }
            throw new Exception(peer.Name + " injoignable (" + (last != null ? last.Message : "") + ")");
        }

        // ---------------- Passe-plat : fichiers envoyés en flux à un PC associé ----------------
        // Le fichier n'est jamais chargé en mémoire : morceaux de 1 Mio, chacun chiffré (AES-256-CBC, IV aléatoire)
        // et authentifié (HMAC-SHA256 sur nonce du transfert + numéro du morceau + IV + données chiffrées),
        // avec la clé de l'association. Trame vide = fin. Le PC qui reçoit écrit dans un fichier caché
        // provisoire, puis le renomme (sans écraser) dans le dossier de réception (Bureau).
        const int Morceau = 1024 * 1024;
        public Func<string> DossierReception;
        readonly Dictionary<string, CancellationTokenSource> fluxEnvois = new Dictionary<string, CancellationTokenSource>();

        public void AnnulerFlux(string transfert)
        {
            CancellationTokenSource c;
            lock (gate) { if (!fluxEnvois.TryGetValue(transfert ?? "", out c)) c = null; }
            if (c != null) try { c.Cancel(); } catch { }
        }

        List<Tuple<string, int>> AdressesDe(LanPeer peer)
        {
            var addrs = new List<Tuple<string, int>>();
            lock (gate)
            {
                LanSeen s;
                if (seen.TryGetValue(peer.Id, out s)) addrs.Add(Tuple.Create(s.Addr, s.Port));
            }
            if (!string.IsNullOrEmpty(peer.Addr) && !addrs.Any(a => a.Item1 == peer.Addr && a.Item2 == peer.Port))
                addrs.Add(Tuple.Create(peer.Addr, peer.Port == 0 ? 47812 : peer.Port));
            return addrs;
        }

        // groupe (facultatif) : envoi d'un dossier, fichier par fichier. Champs ajoutés à l'en-tête :
        // groupe (identifiant stable de l'envoi du dossier), rel (chemin relatif « Dossier/sous/fichier »),
        // repertoire (true = sous-dossier vide à recréer), groupeNb, groupeIndex, groupeTotal, groupeAvant (octets déjà envoyés).
        public async Task<object> EnvoyerFlux(string peerId, string chemin, string transfert, Dictionary<string, object> groupe)
        {
            var peer = Peer(peerId);
            if (peer == null) throw new Exception("PC non associé.");
            bool repertoire = groupe != null && groupe.ContainsKey("repertoire") && true.Equals(groupe["repertoire"]);
            var fi = new FileInfo(chemin ?? "");
            if (repertoire ? !Directory.Exists(chemin ?? "") : !fi.Exists) throw new Exception("Introuvable : " + chemin);
            var addrs = AdressesDe(peer);
            if (addrs.Count == 0) throw new Exception(peer.Name + " n'a pas encore été vu sur le réseau.");
            if (string.IsNullOrEmpty(transfert)) transfert = Guid.NewGuid().ToString("N");
            var cts = new CancellationTokenSource();
            lock (gate) fluxEnvois[transfert] = cts;
            try
            {
                Exception last = null;
                foreach (var a in addrs)
                {
                    bool commence = false;
                    try { return await EnvoyerFluxVers(peer, a.Item1, a.Item2, fi, repertoire, groupe, transfert, cts.Token, () => commence = true); }
                    catch (Exception ex) { last = ex; }
                    if (cts.IsCancellationRequested) throw new Exception("Envoi annulé.");
                    if (commence) break; // l'envoi avait commencé : pas de nouvel essai par une autre adresse
                }
                bool injoignable = last == null || last is SocketException || last.InnerException is SocketException || last.Message.StartsWith("pas de réponse");
                throw new Exception(injoignable ? peer.Name + " ne répond pas : PC éteint, ou Les Baux Kinés fermé sur ce PC ?" : peer.Name + " : " + last.Message);
            }
            finally
            {
                lock (gate) fluxEnvois.Remove(transfert);
                cts.Dispose();
            }
        }

        async Task<object> EnvoyerFluxVers(LanPeer peer, string addr, int port, FileInfo fi, bool repertoire, Dictionary<string, object> groupe, string transfert, CancellationToken ct, Action commence)
        {
            byte[] key = Convert.FromBase64String(peer.Key);
            byte[] enc = Hmac(key, Encoding.UTF8.GetBytes("enc")), mac = Hmac(key, Encoding.UTF8.GetBytes("mac"));
            using (var c = new TcpClient())
            using (ct.Register(() => { try { c.Close(); } catch { } }))
            {
                var conn = c.ConnectAsync(addr, port);
                if (await Task.WhenAny(conn, Task.Delay(4000)) != conn) throw new Exception("pas de réponse de " + addr);
                await conn;
                var s = c.GetStream();
                long total = repertoire ? 0 : fi.Length;
                var h = new Dictionary<string, object> { { "nom", fi.Name }, { "taille", total }, { "transfert", transfert }, { "de", Name } };
                if (groupe != null) foreach (var kv in groupe) if (!h.ContainsKey(kv.Key)) h[kv.Key] = kv.Value;
                string entete = json.Serialize(h);
                var req = Seal(key, entete);
                req["t"] = "flux"; req["id"] = cfg.Id;
                await Delai(WriteFrame(s, Encoding.UTF8.GetBytes(json.Serialize(req))), 30000, c);
                var r1 = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(await Delai(ReadFrame(s), 30000, c)));
                if (r1.ContainsKey("err")) throw new Exception((string)r1["err"]);
                var accord = json.Deserialize<Dictionary<string, object>>(Open(key, r1));
                byte[] nonce = Convert.FromBase64String((string)accord["nonce"]);
                commence();
                Vu(peer, addr, port);
                long envoye = 0, seq = 0;
                DateTime dernier = DateTime.MinValue;
                var buf = new byte[Morceau];
                if (!repertoire) // sous-dossier vide : aucune donnée, juste la trame de fin
                using (var f = new FileStream(fi.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1 << 16, true))
                using (var aes = Aes.Create())
                {
                    while (true)
                    {
                        int n = 0, r;
                        while (n < buf.Length && (r = await f.ReadAsync(buf, n, buf.Length - n)) > 0) n += r;
                        if (n == 0) break;
                        byte[] trame = ChiffrerMorceau(aes, enc, mac, nonce, seq++, buf, n);
                        await Delai(WriteFrame(s, trame), 120000, c);
                        envoye += n;
                        if ((DateTime.UtcNow - dernier).TotalMilliseconds >= 250)
                        {
                            dernier = DateTime.UtcNow;
                            Emit("flux:progres", new Dictionary<string, object> { { "transfert", transfert }, { "envoye", envoye }, { "total", total } });
                        }
                        if (n < buf.Length) break;
                    }
                }
                await Delai(WriteFrame(s, new byte[0]), 30000, c);
                var r2 = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(await Delai(ReadFrame(s), 120000, c)));
                if (r2.ContainsKey("err")) throw new Exception((string)r2["err"]);
                Emit("flux:progres", new Dictionary<string, object> { { "transfert", transfert }, { "envoye", envoye }, { "total", total } });
                var res = json.Deserialize<Dictionary<string, object>>(Open(key, r2));
                res["taille"] = total;
                return res;
            }
        }

        async Task RecevoirFlux(Dictionary<string, object> req, NetworkStream s, TcpClient c, string remote)
        {
            string id = req.ContainsKey("id") ? req["id"] as string : null;
            var peer = string.IsNullOrEmpty(id) ? null : Peer(id);
            if (peer == null) { await WriteFrame(s, Erreur("Ce PC n'est plus associé : refaites l'association.")); return; }
            byte[] key = Convert.FromBase64String(peer.Key);
            byte[] enc = Hmac(key, Encoding.UTF8.GetBytes("enc")), mac = Hmac(key, Encoding.UTF8.GetBytes("mac"));
            Dictionary<string, object> h = null;
            string errEntete = null;
            try { h = json.Deserialize<Dictionary<string, object>>(Open(key, req)); }
            catch (Exception ex) { errEntete = ex.Message; }
            if (errEntete != null) { await WriteFrame(s, Erreur(errEntete)); return; }
            string nom = NomSur(h.ContainsKey("nom") ? h["nom"] as string : null);
            long taille = h.ContainsKey("taille") ? Convert.ToInt64(h["taille"]) : -1;
            string transfert = h.ContainsKey("transfert") ? h["transfert"] as string : null;
            if (string.IsNullOrEmpty(transfert)) transfert = Guid.NewGuid().ToString("N");
            string dir = DossierReception != null ? DossierReception() : Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string tmp = Path.Combine(dir, "~lbk-" + Guid.NewGuid().ToString("N").Substring(0, 12) + ".part");
            var info = new Dictionary<string, object> { { "transfert", transfert }, { "de", peer.Name }, { "nom", nom }, { "total", taille }, { "recu", 0L }, { "etat", "encours" } };
            // Envoi d'un dossier : le fichier va dans l'arborescence recréée sous le dossier racine de l'envoi
            string groupe = h.ContainsKey("groupe") ? h["groupe"] as string : null;
            string rel = h.ContainsKey("rel") ? h["rel"] as string : null;
            bool repertoire = h.ContainsKey("repertoire") && true.Equals(h["repertoire"]);
            string cible = dir;
            bool fini = false;
            Exception echec = null;
            try
            {
                if (taille < 0) throw new Exception("Taille du fichier inconnue.");
                if (!string.IsNullOrEmpty(groupe) && !string.IsNullOrEmpty(rel))
                {
                    var segs = rel.Split('/', '\\').Where(x => x.Trim().Trim('.').Length > 0).Select(x => NomSur(x)).ToList();
                    if (segs.Count == 0) throw new Exception("Chemin invalide.");
                    string racine = RacineGroupe(peer.Id + "|" + groupe, dir, segs[0]);
                    int nDossiers = repertoire ? segs.Count : segs.Count - 1;
                    cible = racine;
                    for (int i = 1; i < nDossiers; i++) cible = Path.Combine(cible, segs[i]);
                    if (!repertoire && segs.Count > 1) nom = segs[segs.Count - 1];
                    string rf = Path.GetFullPath(racine).TrimEnd('\\') + "\\";
                    if (!(Path.GetFullPath(cible).TrimEnd('\\') + "\\").StartsWith(rf, StringComparison.OrdinalIgnoreCase)) throw new Exception("Chemin invalide.");
                    info["nom"] = nom; info["groupe"] = groupe; info["racine"] = racine; info["groupeNom"] = Path.GetFileName(racine);
                    foreach (string k in new[] { "groupeNb", "groupeIndex", "groupeFichiers", "groupeTotal", "groupeAvant" }) if (h.ContainsKey(k)) info[k] = h[k];
                    if (repertoire) info["repertoire"] = true;
                }
                Directory.CreateDirectory(dir);
                Directory.CreateDirectory(cible);
                if (repertoire) // sous-dossier vide : créé, aucune donnée attendue
                {
                    await WriteFrame(s, Encoding.UTF8.GetBytes(json.Serialize(Seal(key, json.Serialize(new Dictionary<string, object> { { "ok", true }, { "nonce", Convert.ToBase64String(new byte[16]) } })))));
                    if ((await Delai(ReadFrame(s), 120000, c)).Length != 0) throw new Exception("Données inattendues.");
                    fini = true;
                    info["etat"] = "fini"; info["path"] = cible;
                    Emit("flux:recu", new Dictionary<string, object>(info));
                    await WriteFrame(s, Encoding.UTF8.GetBytes(json.Serialize(Seal(key, json.Serialize(new Dictionary<string, object> { { "ok", true }, { "fichier", Path.GetFileName(cible) }, { "pc", Name }, { "dossier", info.ContainsKey("groupeNom") ? info["groupeNom"] : null } })))));
                }
                else
                {
                var nonce = new byte[16];
                using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(nonce);
                using (var f = new FileStream(tmp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1 << 16, true))
                {
                    try { File.SetAttributes(tmp, FileAttributes.Hidden); } catch { }
                    await WriteFrame(s, Encoding.UTF8.GetBytes(json.Serialize(Seal(key, json.Serialize(new Dictionary<string, object> { { "ok", true }, { "nonce", Convert.ToBase64String(nonce) } })))));
                    Emit("flux:recu", new Dictionary<string, object>(info));
                    long recu = 0, seq = 0;
                    DateTime dernier = DateTime.UtcNow;
                    using (var aes = Aes.Create())
                    {
                        while (true)
                        {
                            byte[] trame = await Delai(ReadFrame(s), 120000, c);
                            if (trame.Length == 0) break;
                            byte[] plain = DechiffrerMorceau(aes, enc, mac, nonce, seq++, trame);
                            if (recu + plain.Length > taille) throw new Exception("Fichier plus grand qu'annoncé.");
                            await f.WriteAsync(plain, 0, plain.Length);
                            recu += plain.Length;
                            if ((DateTime.UtcNow - dernier).TotalMilliseconds >= 300)
                            {
                                dernier = DateTime.UtcNow;
                                info["recu"] = recu;
                                Emit("flux:recu", new Dictionary<string, object>(info));
                            }
                        }
                    }
                    if (recu != taille) throw new Exception("Fichier incomplet (" + recu + " octets sur " + taille + ").");
                    info["recu"] = recu;
                }
                string final = CheminLibre(cible, nom);
                File.Move(tmp, final);
                try { File.SetAttributes(final, File.GetAttributes(final) & ~FileAttributes.Hidden); } catch { }
                fini = true;
                info["etat"] = "fini"; info["path"] = final; info["nom"] = Path.GetFileName(final);
                Emit("flux:recu", new Dictionary<string, object>(info));
                if (peer.Addr != remote) { peer.Addr = remote; Save(); }
                Vu(peer, remote, peer.Port == 0 ? 47812 : peer.Port);
                await WriteFrame(s, Encoding.UTF8.GetBytes(json.Serialize(Seal(key, json.Serialize(new Dictionary<string, object> { { "ok", true }, { "fichier", Path.GetFileName(final) }, { "pc", Name }, { "dossier", info.ContainsKey("groupeNom") ? info["groupeNom"] : null } })))));
                }
            }
            catch (Exception ex) { echec = ex; }
            if (echec == null) return;
            if (!fini)
            {
                try { File.Delete(tmp); } catch { }
                info["etat"] = "echec";
                info["erreur"] = echec.Message.StartsWith("Connexion interrompue") || echec is ObjectDisposedException ? "Envoi interrompu par " + peer.Name + "." : echec.Message;
                Emit("flux:recu", new Dictionary<string, object>(info));
            }
            try { await WriteFrame(s, Erreur(echec.Message)); } catch { }
        }

        byte[] Erreur(string message)
        {
            return Encoding.UTF8.GetBytes(json.Serialize(new Dictionary<string, object> { { "err", message } }));
        }

        // Dossier racine d'un envoi de dossier, choisi au premier élément reçu (« Dossier (2) » s'il existe déjà),
        // puis réutilisé pour tout le reste du même envoi (y compris après un « Réessayer »).
        readonly Dictionary<string, Tuple<string, DateTime>> racines = new Dictionary<string, Tuple<string, DateTime>>();
        string RacineGroupe(string cle, string dir, string nom)
        {
            lock (racines)
            {
                foreach (var k in racines.Where(kv => (DateTime.UtcNow - kv.Value.Item2).TotalDays > 2).Select(kv => kv.Key).ToList()) racines.Remove(k);
                Tuple<string, DateTime> t;
                string r;
                if (racines.TryGetValue(cle, out t) && Directory.Exists(t.Item1)) r = t.Item1;
                else { r = CheminLibre(dir, nom); Directory.CreateDirectory(r); }
                racines[cle] = Tuple.Create(r, DateTime.UtcNow);
                return r;
            }
        }

        static string NomSur(string nom)
        {
            nom = Path.GetFileName((nom ?? "").Replace('/', '\\'));
            foreach (char ch in Path.GetInvalidFileNameChars()) nom = nom.Replace(ch.ToString(), "");
            nom = nom.Trim().TrimEnd('.');
            return string.IsNullOrEmpty(nom) ? "Fichier reçu" : nom;
        }

        static string CheminLibre(string dir, string nom)
        {
            string bas = Path.GetFileNameWithoutExtension(nom), ext = Path.GetExtension(nom);
            string f = Path.Combine(dir, nom);
            for (int i = 2; File.Exists(f) || Directory.Exists(f); i++) f = Path.Combine(dir, bas + " (" + i + ")" + ext);
            return f;
        }

        static byte[] Entete(byte[] nonce, long seq)
        {
            var b = new byte[nonce.Length + 8];
            Buffer.BlockCopy(nonce, 0, b, 0, nonce.Length);
            byte[] n = BitConverter.GetBytes(IPAddress.HostToNetworkOrder(seq));
            Buffer.BlockCopy(n, 0, b, nonce.Length, 8);
            return b;
        }

        static byte[] MacMorceau(byte[] mac, byte[] nonce, long seq, byte[] trame, int offset, int len)
        {
            using (var h = new HMACSHA256(mac))
            {
                byte[] e = Entete(nonce, seq);
                h.TransformBlock(e, 0, e.Length, null, 0);
                h.TransformFinalBlock(trame, offset, len);
                return h.Hash;
            }
        }

        // Trame : IV (16) + données chiffrées + HMAC (32)
        static byte[] ChiffrerMorceau(Aes aes, byte[] enc, byte[] mac, byte[] nonce, long seq, byte[] buf, int n)
        {
            var iv = new byte[16];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(iv);
            byte[] c;
            using (var e = aes.CreateEncryptor(enc, iv)) c = e.TransformFinalBlock(buf, 0, n);
            var trame = new byte[16 + c.Length + 32];
            Buffer.BlockCopy(iv, 0, trame, 0, 16);
            Buffer.BlockCopy(c, 0, trame, 16, c.Length);
            byte[] m = MacMorceau(mac, nonce, seq, trame, 0, 16 + c.Length);
            Buffer.BlockCopy(m, 0, trame, 16 + c.Length, 32);
            return trame;
        }

        static byte[] DechiffrerMorceau(Aes aes, byte[] enc, byte[] mac, byte[] nonce, long seq, byte[] trame)
        {
            if (trame.Length < 16 + 16 + 32) throw new Exception("Morceau invalide.");
            int lc = trame.Length - 16 - 32;
            byte[] m = MacMorceau(mac, nonce, seq, trame, 0, 16 + lc);
            int diff = 0;
            for (int i = 0; i < 32; i++) diff |= m[i] ^ trame[16 + lc + i];
            if (diff != 0) throw new Exception("Données refusées (morceau altéré ou clé d'association différente).");
            var iv = new byte[16];
            Buffer.BlockCopy(trame, 0, iv, 0, 16);
            using (var d = aes.CreateDecryptor(enc, iv)) return d.TransformFinalBlock(trame, 16, lc);
        }

        static async Task Delai(Task t, int ms, TcpClient c)
        {
            if (await Task.WhenAny(t, Task.Delay(ms)) != t) { try { c.Close(); } catch { } throw new Exception("délai dépassé"); }
            await t;
        }

        static async Task<T> Delai<T>(Task<T> t, int ms, TcpClient c)
        {
            if (await Task.WhenAny(t, Task.Delay(ms)) != t) { try { c.Close(); } catch { } throw new Exception("délai dépassé"); }
            return await t;
        }

        // ---------------- Serveur ----------------
        async Task AcceptLoop()
        {
            while (true)
            {
                TcpClient c = null;
                try { c = await tcp.AcceptTcpClientAsync(); }
                catch (ObjectDisposedException) { return; }
                catch { }
                if (stopped) return;
                if (c == null) { await Task.Delay(500); continue; }
                var _ = Task.Run(() => Serve(c));
            }
        }

        // Appareils pas encore reconnus (2.31.0) : peu de connexions à la fois, peu de temps, peu de données.
        // Un téléphone associé libère sa place dès que son jeton est vérifié (Mobile.cs).
        const int VisitesMax = 160, VisitesParAdresse = 40, PetiteTrame = 64 * 1024, GrosseInconnue = 64 * 1024 * 1024;
        readonly Dictionary<string, int> visites = new Dictionary<string, int>();
        int grosses;
        bool Entrer(string adresse)
        {
            lock (visites)
            {
                int n;
                visites.TryGetValue(adresse, out n);
                if (n >= VisitesParAdresse || visites.Values.Sum() >= VisitesMax) return false;
                visites[adresse] = n + 1;
                return true;
            }
        }
        void Sortir(string adresse) { lock (visites) { int n; if (visites.TryGetValue(adresse, out n)) { if (n <= 1) visites.Remove(adresse); else visites[adresse] = n - 1; } } }
        bool AdresseConnue(string adresse) { lock (gate) return cfg.Peers.Any(p => { LanSeen s; return p.Addr == adresse || (seen.TryGetValue(p.Id, out s) && s.Addr == adresse); }); }

        async Task Serve(TcpClient c)
        {
            string remote;
            try { remote = ((IPEndPoint)c.Client.RemoteEndPoint).Address.ToString(); } catch { c.Close(); return; }
            if (!Entrer(remote)) { c.Close(); return; }
            int place = 1;
            Action liberer = () => { if (Interlocked.Exchange(ref place, 0) == 1) Sortir(remote); };
            using (var minuteur = new Timer(_ => { try { c.Close(); } catch { } }, null, 15000, Timeout.Infinite))
            using (c)
            {
                Action<int> delai = (s) => { try { minuteur.Change(s > 0 ? s * 1000 : Timeout.Infinite, Timeout.Infinite); } catch { } };
                try
                {
                    var stream = c.GetStream();
                    // Téléphone (HTTP) ou autre PC (trame : longueur sur 4 octets + JSON)
                    var debut = await ReadExact(stream, 4);
                    if (Mobile != null && MobileServer.EstHttp(debut)) { await Mobile.Serve(stream, debut, remote, delai, liberer); return; }
                    int n = IPAddress.NetworkToHostOrder(BitConverter.ToInt32(debut, 0));
                    if (n < 0 || n > 200 * 1024 * 1024) throw new Exception("Trame invalide.");
                    byte[] trame;
                    if (n <= PetiteTrame) trame = await ReadExact(stream, n);
                    else if (AdresseConnue(remote)) { delai(180); trame = await LireParMorceaux(stream, n); }
                    else
                    {
                        // Adresse inconnue : PC associé dont l'adresse vient de changer, ou intrus. Deux à la fois au plus
                        if (n > GrosseInconnue) throw new Exception("Trame invalide.");
                        if (Interlocked.Increment(ref grosses) > 2) { Interlocked.Decrement(ref grosses); throw new Exception("Trop de demandes."); }
                        try { delai(60); trame = await LireParMorceaux(stream, n); } finally { Interlocked.Decrement(ref grosses); }
                    }
                    delai(0);
                    var req = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(trame));
                    // Fichier envoyé en flux par un PC associé (« Passe-plat ») : la connexion reste ouverte pour les morceaux
                    if (req.ContainsKey("t") && req["t"] as string == "flux") { await RecevoirFlux(req, stream, c, remote); return; }
                    Dictionary<string, object> resp;
                    try { resp = await Handle(req, remote); }
                    catch (Exception ex) { resp = new Dictionary<string, object> { { "err", ex.Message } }; }
                    await WriteFrame(stream, Encoding.UTF8.GetBytes(json.Serialize(resp)));
                }
                catch { }
                finally { liberer(); }
            }
        }

        // La mémoire n'est prise qu'au fur et à mesure de ce qui arrive vraiment
        static async Task<byte[]> LireParMorceaux(Stream s, int n)
        {
            var ms = new MemoryStream();
            var buf = new byte[81920];
            while (ms.Length < n)
            {
                int r = await s.ReadAsync(buf, 0, (int)Math.Min(buf.Length, n - ms.Length));
                if (r <= 0) throw new IOException("Connexion interrompue.");
                ms.Write(buf, 0, r);
            }
            return ms.ToArray();
        }

        async Task<Dictionary<string, object>> Handle(Dictionary<string, object> req, string remote)
        {
            string t = req.ContainsKey("t") ? req["t"] as string : null;
            string id = req.ContainsKey("id") ? req["id"] as string : null;
            if (string.IsNullOrEmpty(id) || id == cfg.Id) throw new Exception("Requête invalide.");
            if (t == "pair1")
            {
                if (pin == null || DateTime.UtcNow > pinUntil)
                    throw new Exception("Ce PC n'attend pas d'association : cliquez sur « Associer un PC » sur les deux PC.");
                using (var ecdh = NewEcdh())
                {
                    var nonce = new byte[16];
                    using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(nonce);
                    var p = new LanPending { Shared = EcdhShared(ecdh, (string)req["pub"]), Nonce = Convert.ToBase64String(nonce), Name = req["name"] as string ?? "PC", Addr = remote, At = DateTime.UtcNow, Port = req.ContainsKey("port") ? Convert.ToInt32(req["port"]) : 47812 };
                    lock (gate) { if (pending.Count >= 20) pending.Clear(); pending[id] = p; }
                    return new Dictionary<string, object> { { "id", cfg.Id }, { "name", Name }, { "pub", Convert.ToBase64String(ecdh.PublicKey.ToByteArray()) }, { "nonce", p.Nonce } };
                }
            }
            if (t == "pair2")
            {
                LanPending p;
                lock (gate) { if (!pending.TryGetValue(id, out p)) p = null; pending.Remove(id); }
                string code = pin;
                if (p == null || code == null || DateTime.UtcNow > pinUntil) throw new Exception("Association expirée : recommencez.");
                if (!FixedEquals(req["proof"] as string, Proof(p.Shared, "client", code, p.Nonce)))
                {
                    if (++pinFails >= 5) { pin = null; Emit("lan:pairfail", new Dictionary<string, object> { { "reason", "Trop d'essais : code annulé." } }); }
                    throw new Exception("Code incorrect.");
                }
                var peer = new LanPeer {
                    Id = id, Name = p.Name, Addr = remote, Port = p.Port, PairedAt = DateTime.Now.ToString("s"),
                    Key = Convert.ToBase64String(Hmac(p.Shared, Encoding.UTF8.GetBytes("cle|" + code + "|" + p.Nonce))),
                };
                LanSeen s;
                lock (gate) { if (seen.TryGetValue(id, out s)) { peer.Port = s.Port; peer.Addr = s.Addr; } cfg.Peers.RemoveAll(x => x.Id == id); cfg.Peers.Add(peer); }
                Save();
                pin = null;
                Emit("lan:paired", new Dictionary<string, object> { { "id", peer.Id }, { "name", peer.Name } });
                return new Dictionary<string, object> { { "ok", true }, { "proof", Proof(p.Shared, "server", code, p.Nonce) } };
            }
            if (t == "fichier")
            {
                var peer = Peer(id);
                if (peer == null) throw new Exception("Ce PC n'est plus associé : refaites l'association.");
                byte[] key = Convert.FromBase64String(peer.Key);
                string payload = Open(key, req);
                if (OnFichier == null) throw new Exception("Application pas encore prête.");
                return Seal(key, OnFichier(payload));
            }
            if (t == "sms")
            {
                var peer = Peer(id);
                if (peer == null) throw new Exception("Ce PC n'est plus associé : refaites l'association.");
                byte[] key = Convert.FromBase64String(peer.Key);
                string payload = Open(key, req);
                if (OnSms == null) throw new Exception("Application pas encore prête.");
                return Seal(key, await OnSms(payload));
            }
            if (t == "mail" || t == "compte")
            {
                var peer = Peer(id);
                if (peer == null) throw new Exception("Ce PC n'est plus associé : refaites l'association.");
                byte[] key = Convert.FromBase64String(peer.Key);
                string payload = Open(key, req);
                if (OnMail == null || OnCompte == null) throw new Exception("Application pas encore prête.");
                if (t == "compte") return Seal(key, await OnCompte(payload));
                var d = json.Deserialize<Dictionary<string, object>>(payload);
                string reference = d.ContainsKey("ref") ? d["ref"] as string : null;
                if (string.IsNullOrEmpty(reference)) throw new Exception("Demande invalide.");
                lock (mailsVus)
                {
                    if (mailsVus.Contains(reference)) throw new Exception("Demande déjà traitée.");
                    mailsVus.Enqueue(reference);
                    while (mailsVus.Count > 5000) mailsVus.Dequeue();
                }
                return Seal(key, OnMail(payload));
            }
            if (t == "sync")
            {
                var peer = Peer(id);
                if (peer == null) throw new Exception("Ce PC n'est plus associé : refaites l'association.");
                byte[] key = Convert.FromBase64String(peer.Key);
                string payload = Open(key, req);
                if (OnIncoming == null) throw new Exception("Application pas encore prête.");
                string merged = await OnIncoming(payload);
                if (peer.Addr != remote) { peer.Addr = remote; Save(); }
                Vu(peer, remote, peer.Port == 0 ? 47812 : peer.Port);
                return Seal(key, merged);
            }
            throw new Exception("Requête inconnue.");
        }

        // ---------------- Transport ----------------
        async Task<Dictionary<string, object>> Request(string addr, int port, Dictionary<string, object> req, int timeoutMs)
        {
            using (var c = new TcpClient())
            {
                var conn = c.ConnectAsync(addr, port);
                if (await Task.WhenAny(conn, Task.Delay(4000)) != conn) throw new Exception("pas de réponse de " + addr);
                await conn;
                var stream = c.GetStream();
                var work = Task.Run(async () => {
                    await WriteFrame(stream, Encoding.UTF8.GetBytes(json.Serialize(req)));
                    return json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(await ReadFrame(stream)));
                });
                if (await Task.WhenAny(work, Task.Delay(timeoutMs)) != work) throw new Exception("délai dépassé");
                var r = await work;
                if (r.ContainsKey("err")) throw new Exception((string)r["err"]);
                return r;
            }
        }

        static async Task WriteFrame(Stream s, byte[] data)
        {
            var len = BitConverter.GetBytes(IPAddress.HostToNetworkOrder(data.Length));
            await s.WriteAsync(len, 0, 4);
            await s.WriteAsync(data, 0, data.Length);
            await s.FlushAsync();
        }

        static async Task<byte[]> ReadFrame(Stream s)
        {
            var len = await ReadExact(s, 4);
            int n = IPAddress.NetworkToHostOrder(BitConverter.ToInt32(len, 0));
            if (n < 0 || n > 200 * 1024 * 1024) throw new Exception("Trame invalide.");
            return await ReadExact(s, n);
        }

        static async Task<byte[]> ReadExact(Stream s, int n)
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

        // ---------------- Chiffrement ----------------
        static byte[] Hmac(byte[] key, byte[] data) { using (var h = new HMACSHA256(key)) return h.ComputeHash(data); }

        static Dictionary<string, object> Seal(byte[] key, string plain)
        {
            byte[] enc = Hmac(key, Encoding.UTF8.GetBytes("enc")), mac = Hmac(key, Encoding.UTF8.GetBytes("mac"));
            using (var aes = Aes.Create())
            {
                aes.Key = enc; aes.GenerateIV();
                byte[] data = Encoding.UTF8.GetBytes(plain);
                byte[] c;
                using (var e = aes.CreateEncryptor()) c = e.TransformFinalBlock(data, 0, data.Length);
                byte[] m = Hmac(mac, aes.IV.Concat(c).ToArray());
                return new Dictionary<string, object> { { "iv", Convert.ToBase64String(aes.IV) }, { "c", Convert.ToBase64String(c) }, { "m", Convert.ToBase64String(m) } };
            }
        }

        static string Open(byte[] key, Dictionary<string, object> box)
        {
            byte[] enc = Hmac(key, Encoding.UTF8.GetBytes("enc")), mac = Hmac(key, Encoding.UTF8.GetBytes("mac"));
            byte[] iv = Convert.FromBase64String((string)box["iv"]), c = Convert.FromBase64String((string)box["c"]);
            if (!FixedEquals((string)box["m"], Convert.ToBase64String(Hmac(mac, iv.Concat(c).ToArray()))))
                throw new Exception("Données refusées (clé d'association différente) : refaites l'association.");
            using (var aes = Aes.Create())
            {
                aes.Key = enc; aes.IV = iv;
                using (var d = aes.CreateDecryptor()) return Encoding.UTF8.GetString(d.TransformFinalBlock(c, 0, c.Length));
            }
        }

        static bool FixedEquals(string a, string b)
        {
            if (a == null || b == null || a.Length != b.Length) return false;
            int diff = 0;
            for (int i = 0; i < a.Length; i++) diff |= a[i] ^ b[i];
            return diff == 0;
        }
    }
}
