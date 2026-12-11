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
        Timer announceTimer;
        string pin;
        DateTime pinUntil;
        int pinFails;

        public readonly string Name = Environment.MachineName;
        public string ListenError;
        public Action<string, object> Emit = delegate { };              // évènement vers l'interface
        public Func<string, Task<string>> OnIncoming;                   // données reçues → données fusionnées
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
                    Task.Run(() => AcceptLoop());
                    return true;
                }
                catch (Exception ex)
                {
                    try { if (l != null) l.Stop(); } catch { }
                    ListenError = "Écoute impossible sur le port " + tcpPort + " : " + ex.Message;
                    return false;
                }
            }
        }

        // Fermeture de l'appli : libère les ports avant une éventuelle relance
        public void Stop()
        {
            stopped = true;
            try { if (retryTimer != null) retryTimer.Dispose(); } catch { }
            try { if (announceTimer != null) announceTimer.Dispose(); } catch { }
            try { if (tcp != null) tcp.Stop(); } catch { }
            try { if (udp != null) udp.Close(); } catch { }
        }

        // Annonce : « LBK1|HELLO|id|nom|portTCP » ; « QUERY » demande aux autres de s'annoncer
        public void Announce(bool query)
        {
            if (udp == null) return;
            byte[] msg = Encoding.UTF8.GetBytes(Proto + "|" + (query ? "QUERY" : "HELLO") + "|" + cfg.Id + "|" + Name.Replace("|", " ") + "|" + tcpPort);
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
                    bool nouveau;
                    lock (gate)
                    {
                        LanSeen s;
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
                    bool online = seen.TryGetValue(p.Id, out s) && (DateTime.UtcNow - s.At).TotalSeconds < 150;
                    peers.Add(new Dictionary<string, object> { { "id", p.Id }, { "name", p.Name }, { "addr", p.Addr ?? "" }, { "online", online }, { "pairedAt", p.PairedAt ?? "" }, { "seenAt", s != null ? s.At.ToLocalTime().ToString("s") : "" } });
                }
                foreach (var s in seen.Values)
                {
                    if ((DateTime.UtcNow - s.At).TotalSeconds > 150 || cfg.Peers.Any(p => p.Id == s.Id)) continue;
                    others.Add(new Dictionary<string, object> { { "id", s.Id }, { "name", s.Name }, { "addr", s.Addr }, { "port", s.Port } });
                }
            }
            bool pairing = pin != null && DateTime.UtcNow < pinUntil;
            return new Dictionary<string, object> {
                { "id", cfg.Id }, { "name", Name }, { "port", tcpPort }, { "addresses", LocalAddresses() },
                { "listenError", ListenError ?? "" }, { "tcpPort", tcpPort }, { "udpPort", udpPort }, { "peers", peers }, { "others", others },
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
            lock (gate) cfg.Peers.RemoveAll(p => p.Id == id);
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
                catch (Exception ex) { last = ex; }
            }
            throw new Exception(peer.Name + " injoignable (" + (last != null ? last.Message : "") + ")");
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

        async Task Serve(TcpClient c)
        {
            using (c)
            {
                try
                {
                    var stream = c.GetStream();
                    stream.ReadTimeout = 30000;
                    string remote = ((IPEndPoint)c.Client.RemoteEndPoint).Address.ToString();
                    // Téléphone (HTTP) ou autre PC (trame : longueur sur 4 octets + JSON)
                    var debut = await ReadExact(stream, 4);
                    if (Mobile != null && MobileServer.EstHttp(debut)) { await Mobile.Serve(stream, debut, remote); return; }
                    int n = IPAddress.NetworkToHostOrder(BitConverter.ToInt32(debut, 0));
                    if (n < 0 || n > 200 * 1024 * 1024) throw new Exception("Trame invalide.");
                    var req = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(await ReadExact(stream, n)));
                    Dictionary<string, object> resp;
                    try { resp = await Handle(req, remote); }
                    catch (Exception ex) { resp = new Dictionary<string, object> { { "err", ex.Message } }; }
                    await WriteFrame(stream, Encoding.UTF8.GetBytes(json.Serialize(resp)));
                }
                catch { }
            }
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
                    lock (gate) pending[id] = p;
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
