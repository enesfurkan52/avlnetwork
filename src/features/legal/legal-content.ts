export type LegalLocale = "en" | "tr";

export interface LegalDetail {
  title: string;
  body: string;
}

export interface LegalSection {
  id: string;
  title: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];
  details?: readonly LegalDetail[];
}

export interface LegalDocumentContent {
  slug: "privacy" | "terms";
  eyebrow: string;
  title: string;
  description: string;
  revisionLabel: string;
  revision: string;
  effectiveLabel: string;
  effectiveDate: string;
  statusLabel: string;
  currentLabel: string;
  contentsLabel: string;
  noticeTitle: string;
  notice: string;
  relatedHref: "/privacy" | "/terms";
  relatedLabel: string;
  supportLabel: string;
  sections: readonly LegalSection[];
}

const privacyEn: LegalDocumentContent = {
  slug: "privacy",
  eyebrow: "Legal and privacy",
  title: "Privacy Policy and KVKK Information Notice",
  description:
    "How AVL Network collects, uses, shares, protects, and retains personal data across the website, pilot portal, simulator clients, support system, and live network.",
  revisionLabel: "Revision",
  revision: "1.0",
  effectiveLabel: "Effective",
  effectiveDate: "1 August 2026",
  statusLabel: "Policy status",
  currentLabel: "Current",
  contentsLabel: "On this page",
  noticeTitle: "Plain-language summary",
  notice:
    "AVL Network uses the data needed to create and secure your account, operate flight plans and the live simulation network, show the public information you choose to share, provide support, and prevent abuse. We do not sell personal data or use advertising cookies. Live-network participation necessarily shares operational flight data with other connected pilots and the public radar.",
  relatedHref: "/terms",
  relatedLabel: "Read the Terms of Use",
  supportLabel: "Contact privacy support",
  sections: [
    {
      id: "controller-and-scope",
      title: "1. Data controller, contact, and scope",
      paragraphs: [
        "AVL Network, operated through aviation-lounge.com under the Aviation Lounge name, determines the purposes and means of the processing described in this notice and acts as the data controller for the service. Privacy and data-rights requests may be submitted through the authenticated or public Support page.",
        "This notice applies to the AVL Network website and pilot portal, AVLpilot and AVLxPilot clients, authentication and account-review services, flight plans and flight records, live WebSocket network and radar, notifications, downloads, and support channels. Third-party websites and services linked from AVL Network publish their own privacy notices.",
      ],
    },
    {
      id: "data-categories",
      title: "2. Personal data we process",
      details: [
        {
          title: "Account and identity",
          body: "Email address, password hash, email-verification and account status, immutable Pilot ID, real name, public display name, country, preferred simulator, profile image, biography, account role, acceptance timestamps, and account dates. Plaintext passwords are not stored.",
        },
        {
          title: "Security and device signals",
          body: "Session and refresh-token records, client product and version, user agent, cryptographic public-key or proof identifiers, hashed IP and client-instance values, rate-limit records, security events, risk categories, confidence values, and HMAC-protected matching signals. Raw secrets and authenticator codes are not written to audit metadata.",
        },
        {
          title: "Flight planning and history",
          body: "Callsign, aircraft and airline ICAO codes, registration, route, departure and destination, alternates, times, altitude and speed, equipment and capability fields, persons on board when supplied, remarks, simulator, filing state, operational milestones, duration, distance, and completion or diversion status.",
        },
        {
          title: "Live network and radar",
          body: "While connected: latitude, longitude, altitude, heading, speed, vertical rate, aircraft state, radio and transponder state, lights, gear and flap state, simulator/client identifiers, livery and model-matching information, timestamps, connection health, and session end reason.",
        },
        {
          title: "Support and communications",
          body: "Requester name and email, ticket category and severity, subject, messages, reproduction steps, optional image attachments, staff replies, status history, notification preferences, and read status. Do not include passwords, recovery codes, tokens, or unrelated sensitive data in a ticket.",
        },
        {
          title: "Local browser data",
          body: "Strictly necessary authentication cookies; local radar settings, searches, presets and weather preferences; an optional locally remembered SimBrief identifier; download-notice state; and an IndexedDB cryptographic device key used as an optional registration trust signal.",
        },
      ],
    },
    {
      id: "sources",
      title: "3. How data is collected",
      bullets: [
        "Directly from you when you register, edit your profile, file a plan, configure privacy choices, contact support, or use account-security features.",
        "Automatically from the browser, API requests, simulator clients, X-Plane plugin, and live network while you use the service.",
        "From other AVL Network users where their client sends traffic state visible to connected participants.",
        "From SimBrief only when an authenticated user explicitly requests the latest OFP import; AVL Network does not request or store a SimBrief password or Navigraph token.",
        "From operational and security infrastructure, including reverse-proxy request context, database and Redis state, and security review workflows.",
      ],
    },
    {
      id: "purposes-and-legal-bases",
      title: "4. Purposes and legal bases",
      details: [
        {
          title: "Provide the service and perform the user agreement",
          body: "Create and authenticate accounts, assign Pilot IDs, manage sessions, save plans, operate simulator connections, display traffic, calculate history and statistics, deliver requested support, and maintain user settings.",
        },
        {
          title: "Comply with legal obligations and protect legal rights",
          body: "Respond to lawful requests, keep required records, establish or defend legal claims, preserve evidence when an authorized retention hold applies, and meet applicable data-protection and security duties.",
        },
        {
          title: "Legitimate operational and security interests",
          body: "Prevent duplicate or abusive accounts, enforce network rules, detect fraud and unauthorized access, rate-limit requests, diagnose failures, protect other users, maintain service integrity, and measure bounded operational health, subject to a rights-and-interests balance.",
        },
        {
          title: "Consent where required",
          body: "Optional non-essential communications or processing that legally requires consent is performed on that basis. A user may withdraw consent prospectively without affecting processing already carried out lawfully. Core account and network processing cannot be disabled while continuing to use the corresponding feature.",
        },
      ],
      paragraphs: [
        "Under Turkish Law No. 6698, these grounds may include express legal authorization, necessity for forming or performing a contract, compliance with a legal obligation, establishment or protection of a right, legitimate interests that do not harm fundamental rights, and explicit consent where no other ground applies. For users protected by the GDPR, corresponding grounds include contract, legal obligation, legitimate interests, and consent.",
      ],
    },
    {
      id: "public-and-network-data",
      title: "5. What other users and the public can see",
      paragraphs: [
        "When you connect to AVL Network, your operational identity and live aircraft state must be distributed to other connected clients so model matching and traffic rendering work. The public radar may show callsign, aircraft type, route context, position, altitude, speed, heading, and status. This live visibility is inherent to network participation and ends after the session is closed and live state expires.",
        "Public profile discovery, aggregate statistics, and completed-flight history are controlled separately in Settings. Depending on those choices, other people may see your display name, Pilot ID, biography, simulator preference, statistics, or shared flight records. Your registered real name, email, password hash, security signals, and support content are not public profile fields.",
      ],
    },
    {
      id: "cookies-and-storage",
      title: "6. Cookies and device storage",
      paragraphs: [
        "AVL Network uses HttpOnly, same-site authentication cookies to keep web sessions secure. A short-lived access credential and a rotating refresh credential are required for signed-in portal features. Selecting ‘keep me signed in’ may extend the session for up to 30 days; otherwise the normal web session is shorter.",
        "Local Storage holds non-authoritative interface preferences such as radar configuration, recent searches, filter presets, weather settings, and notices already dismissed. IndexedDB may hold a non-exportable device private key whose public proof helps detect registration abuse. Clearing browser data removes these local preferences or proof and may sign you out. AVL Network does not presently use advertising or cross-site behavioral-marketing cookies.",
      ],
    },
    {
      id: "sharing-and-providers",
      title: "7. Recipients, processors, and integrations",
      bullets: [
        "Other pilots and public radar viewers receive the live or public operational fields described above.",
        "Infrastructure providers may process encrypted traffic, application hosting, databases, Redis state, backups, logs, or network-security data on AVL Network's instructions.",
        "Resend processes destination email and transactional message delivery information for verification, password reset, Pilot ID reminders, and essential account mail when enabled.",
        "An S3-compatible private object-storage provider stores support image attachments when that feature is configured.",
        "OpenWeather provides optional weather-map tiles. SimBrief provides the latest OFP only after the user requests an import. DB-IP data supports IP geolocation attribution. Each provider's own terms may also apply.",
        "Authorized administrators and support personnel access only the data needed for their duties. Role checks, audit logging, and step-up controls protect sensitive administrative actions.",
        "Information may be disclosed where required by law, a valid authority request, or to protect users, the service, or legal rights. AVL Network does not sell or rent personal data.",
      ],
    },
    {
      id: "international-transfers",
      title: "8. International data transfers",
      paragraphs: [
        "AVL Network is accessible internationally and some infrastructure, email, storage, or integration providers may process data outside the user's country. Where cross-border transfer rules apply, transfers are limited to what is necessary and handled under the lawful transfer mechanisms, safeguards, permissions, or exceptions available under applicable law.",
        "Because provider locations and sub-processors can change, a user who needs current transfer details for a specific request should contact Support before submitting optional content such as attachments.",
      ],
    },
    {
      id: "retention",
      title: "9. Retention and deletion",
      details: [
        {
          title: "Accounts and flight records",
          body: "Kept while the account remains active and afterward only as needed for account administration, network integrity, legal obligations, disputes, and legitimate recordkeeping. Deletion requests are assessed against records that must be retained or de-identified.",
        },
        {
          title: "Sessions and one-time tokens",
          body: "Session records expire according to the selected session type; ordinary remembered sessions may last up to 30 days. Verification, password-reset, network-ticket, and other one-time credentials expire automatically and are stored in hashed form where applicable.",
        },
        {
          title: "Registration risk signals",
          body: "HMAC-protected registration risk signals are configured with a 180-day lifetime unless a documented review hold temporarily prevents scheduled deletion.",
        },
        {
          title: "Support attachments and tickets",
          body: "Support image attachments receive a 180-day scheduled expiry. Closed or merged tickets may receive a separate retention expiry. A documented legal or security hold can pause deletion until the hold ends or is released.",
        },
        {
          title: "Live state and operational metrics",
          body: "Live Redis traffic state is temporary and removed or allowed to expire when a network session ends. Bounded operational rollups and notifications carry expiry dates and are deleted by scheduled maintenance.",
        },
      ],
      paragraphs: [
        "Backups may retain deleted information for a limited recovery cycle before overwrite. Data can be retained longer when law, an active investigation, abuse prevention, security response, or the establishment, exercise, or defense of a legal claim requires it.",
      ],
    },
    {
      id: "security",
      title: "10. Security safeguards",
      paragraphs: [
        "AVL Network uses Argon2id password hashing, encrypted HTTPS/WSS transport, short-lived signed access tokens, database-backed sessions, rotated opaque refresh tokens, same-origin checks, bounded schema validation, rate limits, internal-only database and Redis networking, least-privilege administrative access, audit records, and step-up authentication for sensitive review actions.",
        "No online service can guarantee absolute security. Users must use a unique password, protect their email and authenticator, keep clients updated, avoid sharing session or recovery material, and report suspected compromise through Support without placing secrets in the report.",
      ],
    },
    {
      id: "automated-review",
      title: "11. Account risk review and automated signals",
      paragraphs: [
        "Registration may create privacy-preserving risk signals from normalized identity overlap, hashed or HMAC-protected network and device evidence, and velocity patterns. These signals help identify likely duplicate or abusive registrations. They are explanatory categories and confidence indicators, not raw device identifiers exposed to ordinary administrators.",
        "A risk result can delay activation and refer an application for human administrative review. Sensitive final actions require recorded reasons and protected approval controls. A user may contact Support to request information, correct inaccurate account data, or contest a decision as permitted by applicable law.",
      ],
    },
    {
      id: "rights",
      title: "12. Your privacy rights",
      bullets: [
        "Learn whether personal data is processed and request information or a copy.",
        "Learn the purposes of processing and whether data is used consistently with those purposes.",
        "Learn the recipients to whom data has been transferred, domestically or abroad, where applicable.",
        "Request correction of incomplete or inaccurate data and notification of eligible recipients.",
        "Request deletion, destruction, restriction, or anonymization where the legal conditions are met.",
        "Object to results arising exclusively from automated analysis and contest an eligible decision.",
        "Request compensation where unlawful processing causes damage, subject to applicable law.",
        "Where the GDPR applies, request portability, object to legitimate-interest processing, restrict processing, withdraw consent, and complain to the competent supervisory authority.",
      ],
      paragraphs: [
        "Submit a request through Support and identify the account and right involved. AVL Network may request proportionate information to verify identity before disclosing or changing data. Requests are answered within the period required by applicable law. Users may also complain to the Turkish Personal Data Protection Authority or another competent supervisory authority after following any required application procedure.",
      ],
    },
    {
      id: "children",
      title: "13. Children and legal capacity",
      paragraphs: [
        "AVL Network is not designed to solicit personal data from a child who cannot validly accept these documents or provide the required authorization under applicable law. A minor may use the service only with the permission and supervision of a parent or legal guardian where required. A guardian who believes a child supplied data without valid authorization should contact Support.",
      ],
    },
    {
      id: "changes-contact",
      title: "14. Changes and contact",
      paragraphs: [
        "This notice may be updated when the service, providers, legal requirements, or processing practices change. The revision and effective date appear at the top. Material changes will be presented through an appropriate website, account, or service notice before or when they take effect where required.",
        "For privacy questions, access or deletion requests, objections, or complaints, use the Support page. Include only the information needed to identify your account and request; never send a password, refresh token, recovery code, or authenticator secret.",
      ],
    },
  ],
};

const privacyTr: LegalDocumentContent = {
  slug: "privacy",
  eyebrow: "Hukuk ve gizlilik",
  title: "Gizlilik Politikası ve KVKK Aydınlatma Metni",
  description:
    "AVL Network'ün internet sitesi, pilot portalı, simulator istemcileri, destek sistemi ve canlı network genelinde kişisel verileri nasıl topladığı, kullandığı, aktardığı, koruduğu ve sakladığı.",
  revisionLabel: "Revizyon",
  revision: "1.0",
  effectiveLabel: "Yürürlük",
  effectiveDate: "1 Ağustos 2026",
  statusLabel: "Politika durumu",
  currentLabel: "Güncel",
  contentsLabel: "Bu sayfada",
  noticeTitle: "Kısa ve açık özet",
  notice:
    "AVL Network; hesabınızı oluşturmak ve korumak, flight plan ve canlı simülasyon network'ünü işletmek, paylaşmayı seçtiğiniz bilgileri göstermek, destek sunmak ve kötüye kullanımı önlemek için gereken verileri kullanır. Kişisel verileri satmayız ve reklam çerezi kullanmayız. Canlı network'e katılım, operasyonel uçuş verilerinin diğer bağlı pilotlar ve herkese açık radar ile paylaşılmasını zorunlu olarak içerir.",
  relatedHref: "/terms",
  relatedLabel: "Kullanım Koşulları'nı oku",
  supportLabel: "Gizlilik desteğine ulaş",
  sections: [
    {
      id: "controller-and-scope",
      title: "1. Veri sorumlusu, iletişim ve kapsam",
      paragraphs: [
        "Aviation Lounge adı altında aviation-lounge.com üzerinden işletilen AVL Network, bu metinde açıklanan işlemenin amaç ve vasıtalarını belirler ve hizmet bakımından veri sorumlusu olarak hareket eder. Gizlilik ve ilgili kişi hakkı talepleri, giriş yapılmış veya herkese açık Destek sayfası üzerinden iletilebilir.",
        "Bu metin; AVL Network internet sitesi ve pilot portalı, AVLpilot ve AVLxPilot istemcileri, kimlik doğrulama ve hesap inceleme servisleri, flight plan ve uçuş kayıtları, canlı WebSocket network'ü ve radar, bildirimler, indirmeler ve destek kanalları için geçerlidir. AVL Network'ten bağlantı verilen üçüncü taraflar kendi gizlilik metinlerini yayımlar.",
      ],
    },
    {
      id: "data-categories",
      title: "2. İşlediğimiz kişisel veri kategorileri",
      details: [
        {
          title: "Hesap ve kimlik",
          body: "E-posta adresi, parola hash'i, e-posta doğrulama ve hesap durumu, kalıcı Pilot ID, gerçek ad, herkese açık görünen ad, ülke, tercih edilen simulator, profil görseli, biyografi, hesap rolü, kabul zamanları ve hesap tarihleri. Parolalar açık metin olarak saklanmaz.",
        },
        {
          title: "Güvenlik ve cihaz sinyalleri",
          body: "Oturum ve refresh token kayıtları, istemci ürünü ve sürümü, user agent, kriptografik açık anahtar veya kanıt tanımlayıcıları, hash'lenmiş IP ve istemci örneği değerleri, rate-limit kayıtları, güvenlik olayları, risk kategorileri, güven değerleri ve HMAC ile korunan eşleşme sinyalleri. Ham gizli anahtarlar ve authenticator kodları audit metadata'sına yazılmaz.",
        },
        {
          title: "Flight plan ve uçuş geçmişi",
          body: "Callsign, uçak ve havayolu ICAO kodları, registration, rota, kalkış ve varış, alternateler, zamanlar, irtifa ve hız, ekipman ve kabiliyet alanları, girildiğinde yolcu sayısı, remarks, simulator, filing durumu, operasyonel kilometre taşları, süre, mesafe ve tamamlama veya diversion durumu.",
        },
        {
          title: "Canlı network ve radar",
          body: "Bağlantı sırasında enlem, boylam, irtifa, heading, hız, dikey hız, aircraft state, radio ve transponder durumu, ışıklar, gear ve flap durumu, simulator/istemci tanımlayıcıları, livery ve model-matching bilgileri, zaman damgaları, bağlantı sağlığı ve oturum bitiş nedeni.",
        },
        {
          title: "Destek ve iletişim",
          body: "Talep sahibinin adı ve e-postası, ticket kategori ve önem derecesi, konu, mesajlar, tekrar adımları, isteğe bağlı görsel ekleri, ekip yanıtları, durum geçmişi, bildirim tercihleri ve okunma durumu. Ticket'a parola, kurtarma kodu, token veya ilgisiz hassas veri eklemeyin.",
        },
        {
          title: "Yerel tarayıcı verileri",
          body: "Kesinlikle gerekli authentication çerezleri; yerel radar ayarları, aramalar, preset ve hava durumu tercihleri; isteğe bağlı hatırlanan SimBrief tanımlayıcısı; indirme duyurusu durumu ve kayıt sırasında isteğe bağlı güven sinyali olarak kullanılan IndexedDB kriptografik cihaz anahtarı.",
        },
      ],
    },
    {
      id: "sources",
      title: "3. Verilerin toplanma yöntemi",
      bullets: [
        "Kayıt olurken, profili düzenlerken, plan gönderirken, gizlilik tercihlerini ayarlarken, destekle iletişim kurarken veya hesap güvenliği özelliklerini kullanırken doğrudan sizden.",
        "Hizmeti kullanırken tarayıcı, API istekleri, simulator istemcileri, X-Plane plugin'i ve canlı network üzerinden otomatik olarak.",
        "Diğer AVL Network kullanıcılarının istemcilerinin bağlı katılımcılara görünen trafik durumunu göndermesi yoluyla.",
        "Yalnızca giriş yapmış kullanıcı son OFP import'unu açıkça istediğinde SimBrief'ten; AVL Network SimBrief parolası veya Navigraph token'ı istemez ve saklamaz.",
        "Reverse proxy istek bağlamı, veritabanı ve Redis durumu ile güvenlik inceleme akışları dahil operasyonel ve güvenlik altyapısından.",
      ],
    },
    {
      id: "purposes-and-legal-bases",
      title: "4. İşleme amaçları ve hukuki sebepler",
      details: [
        {
          title: "Hizmeti sunmak ve kullanıcı sözleşmesini ifa etmek",
          body: "Hesap oluşturmak ve doğrulamak, Pilot ID atamak, oturumları yönetmek, planları kaydetmek, simulator bağlantılarını işletmek, trafiği göstermek, geçmiş ve istatistikleri hesaplamak, talep edilen desteği sunmak ve kullanıcı ayarlarını korumak.",
        },
        {
          title: "Hukuki yükümlülükleri ve hakları korumak",
          body: "Hukuka uygun talepleri yanıtlamak, gerekli kayıtları tutmak, hukuki hakları tesis etmek veya savunmak, yetkili bir saklama tedbiri uygulandığında delili korumak ve veri koruma ile güvenlik yükümlülüklerini yerine getirmek.",
        },
        {
          title: "Meşru operasyon ve güvenlik menfaatleri",
          body: "Mükerrer veya kötüye kullanılan hesapları önlemek, network kurallarını uygulamak, dolandırıcılık ve yetkisiz erişimi tespit etmek, istekleri sınırlamak, hataları teşhis etmek, diğer kullanıcıları korumak, servis bütünlüğünü sürdürmek ve sınırlı operasyon sağlığı ölçümleri yapmak; temel hak ve menfaat dengesi gözetilir.",
        },
        {
          title: "Gerektiğinde açık rıza",
          body: "Hukuken açık rıza gerektiren isteğe bağlı iletişim veya işlemler bu sebebe dayanır. Kullanıcı rızasını ileriye etkili olarak geri çekebilir; bu, önceki hukuka uygun işlemeyi etkilemez. Temel hesap ve network işlemleri, ilgili özellik kullanılmaya devam edilirken kapatılamaz.",
        },
      ],
      paragraphs: [
        "6698 sayılı Kanun kapsamında hukuki sebepler; kanunlarda açıkça öngörülme, sözleşmenin kurulması veya ifası için gereklilik, veri sorumlusunun hukuki yükümlülüğü, bir hakkın tesisi/kullanılması/korunması, temel haklara zarar vermeyen meşru menfaat ve başka bir sebep bulunmadığında açık rıza olabilir. GDPR kapsamındaki kullanıcılar için karşılık gelen sebepler sözleşme, hukuki yükümlülük, meşru menfaat ve rızayı içerir.",
      ],
    },
    {
      id: "public-and-network-data",
      title: "5. Diğer kullanıcıların ve kamunun görebileceği veriler",
      paragraphs: [
        "AVL Network'e bağlandığınızda model matching ve trafik gösterimi için operasyonel kimliğiniz ve canlı uçak durumunuz diğer bağlı istemcilere dağıtılır. Herkese açık radar callsign, uçak tipi, rota bağlamı, konum, irtifa, hız, heading ve durumu gösterebilir. Bu canlı görünürlük network katılımının doğal parçasıdır; oturum kapatılıp canlı durum süresi dolduğunda sona erer.",
        "Herkese açık profil keşfi, toplu istatistikler ve tamamlanan uçuş geçmişi Ayarlar'dan ayrı ayrı yönetilir. Tercihlere göre görünen adınız, Pilot ID'niz, biyografiniz, simulator tercihiniz, istatistikleriniz veya paylaşılan uçuşlarınız görülebilir. Kayıtlı gerçek adınız, e-postanız, parola hash'iniz, güvenlik sinyalleriniz ve destek içeriğiniz herkese açık profil alanı değildir.",
      ],
    },
    {
      id: "cookies-and-storage",
      title: "6. Çerezler ve cihaz depolaması",
      paragraphs: [
        "AVL Network web oturumlarını güvenli tutmak için HttpOnly ve same-site authentication çerezleri kullanır. Kısa ömürlü access credential ile döndürülen refresh credential, giriş yapılmış portal özellikleri için gereklidir. ‘Oturumumu açık tut’ seçilirse oturum 30 güne kadar uzayabilir; normal web oturumu daha kısadır.",
        "Local Storage; radar yapılandırması, son aramalar, filtre preset'leri, hava durumu ayarları ve kapatılmış duyurular gibi yetkilendirici olmayan arayüz tercihlerini tutar. IndexedDB, açık anahtarı kayıt kötüye kullanımını tespit etmeye yardımcı olan, dışa aktarılamayan bir cihaz özel anahtarı tutabilir. Tarayıcı verilerini silmek bu tercih veya kanıtı kaldırır ve oturumu kapatabilir. AVL Network şu anda reklam veya siteler arası davranışsal pazarlama çerezi kullanmaz.",
      ],
    },
    {
      id: "sharing-and-providers",
      title: "7. Alıcılar, veri işleyenler ve entegrasyonlar",
      bullets: [
        "Diğer pilotlar ve herkese açık radar izleyicileri yukarıda açıklanan canlı veya herkese açık operasyon alanlarını alır.",
        "Altyapı sağlayıcıları AVL Network talimatıyla şifreli trafik, uygulama hosting'i, veritabanları, Redis durumu, yedekler, loglar veya network güvenliği verilerini işleyebilir.",
        "Etkin olduğunda Resend; doğrulama, parola sıfırlama, Pilot ID hatırlatma ve temel hesap e-postaları için alıcı adresi ve gönderim bilgilerini işler.",
        "Özellik yapılandırıldığında S3 uyumlu özel object storage sağlayıcısı destek görsel eklerini saklar.",
        "OpenWeather isteğe bağlı hava durumu harita katmanlarını sağlar. SimBrief yalnızca kullanıcı import istediğinde son OFP'yi sağlar. DB-IP verileri IP konum atfını destekler. Sağlayıcıların kendi koşulları da uygulanabilir.",
        "Yetkili yönetici ve destek personeli yalnızca görevleri için gereken verilere erişir. Rol kontrolleri, audit kayıtları ve step-up güvenlik hassas idari işlemleri korur.",
        "Kanun, geçerli yetkili makam talebi veya kullanıcıları, hizmeti ya da hukuki hakları korumak gerektirdiğinde veri açıklanabilir. AVL Network kişisel veri satmaz veya kiralamaz.",
      ],
    },
    {
      id: "international-transfers",
      title: "8. Yurt dışına veri aktarımı",
      paragraphs: [
        "AVL Network uluslararası erişime açıktır; bazı altyapı, e-posta, depolama veya entegrasyon sağlayıcıları veriyi kullanıcının ülkesi dışında işleyebilir. Sınır ötesi aktarım kuralları uygulandığında aktarım gerekenle sınırlandırılır ve yürürlükteki hukukun izin verdiği aktarım mekanizması, güvence, izin veya istisnalar kullanılır.",
        "Sağlayıcı konumları ve alt işleyenler değişebileceğinden, belirli bir talep için güncel aktarım ayrıntısına ihtiyaç duyan kullanıcı, görsel ek gibi isteğe bağlı içerik göndermeden önce Destek ile iletişime geçmelidir.",
      ],
    },
    {
      id: "retention",
      title: "9. Saklama ve silme",
      details: [
        {
          title: "Hesaplar ve uçuş kayıtları",
          body: "Hesap aktifken; sonrasında ise yalnızca hesap yönetimi, network bütünlüğü, hukuki yükümlülük, uyuşmazlık ve meşru kayıt tutma için gerektiği kadar saklanır. Silme talepleri, tutulması veya anonimleştirilmesi gereken kayıtlar dikkate alınarak değerlendirilir.",
        },
        {
          title: "Oturumlar ve tek kullanımlık tokenlar",
          body: "Oturum kayıtları seçilen oturum türüne göre sona erer; hatırlanan normal oturumlar 30 güne kadar sürebilir. Doğrulama, parola sıfırlama, network ticket ve diğer tek kullanımlık credential'lar otomatik olarak sona erer ve uygun olduğunda hash'lenmiş biçimde tutulur.",
        },
        {
          title: "Kayıt risk sinyalleri",
          body: "HMAC ile korunan kayıt risk sinyalleri, belgelenmiş bir inceleme tedbiri planlı silmeyi geçici olarak engellemedikçe 180 günlük ömürle yapılandırılır.",
        },
        {
          title: "Destek ekleri ve ticket'lar",
          body: "Destek görsel eklerine 180 günlük planlı sona erme atanır. Kapatılmış veya birleştirilmiş ticket'lara ayrı saklama süresi atanabilir. Belgelenmiş hukuki veya güvenlik tedbiri, sona erene ya da kaldırılana kadar silmeyi durdurabilir.",
        },
        {
          title: "Canlı durum ve operasyon metrikleri",
          body: "Canlı Redis trafik durumu geçicidir ve network oturumu sona erdiğinde kaldırılır veya süresi dolmaya bırakılır. Sınırlandırılmış operasyon rollup'ları ve bildirimler sona erme tarihi taşır ve planlı bakım tarafından silinir.",
        },
      ],
      paragraphs: [
        "Yedekler, silinen bilgileri üzerine yazılmadan önce sınırlı bir kurtarma döngüsü boyunca tutabilir. Kanun, aktif inceleme, kötüye kullanım önleme, güvenlik müdahalesi veya hukuki hakkın tesisi, kullanılması ya da savunulması gerektirirse veriler daha uzun tutulabilir.",
      ],
    },
    {
      id: "security",
      title: "10. Güvenlik tedbirleri",
      paragraphs: [
        "AVL Network; Argon2id parola hash'leme, şifreli HTTPS/WSS taşıma, kısa ömürlü imzalı access token, veritabanı destekli oturum, döndürülen opaque refresh token, same-origin kontrolü, sınırlandırılmış şema doğrulama, rate limit, yalnızca dahili network'e açık veritabanı ve Redis, en az yetkili idari erişim, audit kaydı ve hassas inceleme işlemlerinde step-up authentication kullanır.",
        "Hiçbir çevrim içi hizmet mutlak güvenliği garanti edemez. Kullanıcı benzersiz parola kullanmalı, e-posta ve authenticator'ını korumalı, istemcileri güncel tutmalı, oturum/kurtarma materyalini paylaşmamalı ve şüpheli ihlali Destek'e sır eklemeden bildirmelidir.",
      ],
    },
    {
      id: "automated-review",
      title: "11. Hesap risk incelemesi ve otomatik sinyaller",
      paragraphs: [
        "Kayıt işlemi; normalize edilmiş kimlik benzerliği, hash veya HMAC ile korunan network ve cihaz delili ile hız örüntülerinden gizlilik odaklı risk sinyalleri üretebilir. Bunlar muhtemel mükerrer veya kötüye kullanılan kaydı belirlemeye yardımcı olur. Sinyaller açıklayıcı kategori ve güven göstergeleridir; normal yöneticilere ham cihaz tanımlayıcısı gösterilmez.",
        "Risk sonucu aktivasyonu geciktirebilir ve başvuruyu insan tarafından idari incelemeye yönlendirebilir. Hassas nihai işlemler kayıtlı gerekçe ve korumalı onay kontrolleri gerektirir. Kullanıcı, yürürlükteki hukukun izin verdiği ölçüde bilgi almak, hatalı hesap verisini düzeltmek veya karara itiraz etmek için Destek'e başvurabilir.",
      ],
    },
    {
      id: "rights",
      title: "12. İlgili kişi haklarınız",
      bullets: [
        "Kişisel verinin işlenip işlenmediğini öğrenme ve bilgi veya kopya talep etme.",
        "İşleme amacını ve verilerin amaca uygun kullanılıp kullanılmadığını öğrenme.",
        "Uygulanabildiği ölçüde yurt içinde veya yurt dışında verinin aktarıldığı alıcıları öğrenme.",
        "Eksik veya yanlış verinin düzeltilmesini ve uygun alıcılara bildirilmesini isteme.",
        "Hukuki koşullar oluştuğunda silme, yok etme, kısıtlama veya anonimleştirme isteme.",
        "Yalnızca otomatik analizden doğan sonuca itiraz etme ve uygun bir karara karşı çıkma.",
        "Hukuka aykırı işleme zarara neden olduğunda uygulanabilir hukuk çerçevesinde tazminat isteme.",
        "GDPR uygulandığında taşınabilirlik, meşru menfaate dayalı işleme itiraz, kısıtlama, rızayı geri çekme ve yetkili denetim makamına şikâyet haklarını kullanma.",
      ],
      paragraphs: [
        "Talebi Destek üzerinden iletin ve ilgili hesap ile hakkı belirtin. AVL Network, veriyi açıklamadan veya değiştirmeden önce kimliği doğrulamak için ölçülü ek bilgi isteyebilir. Talepler yürürlükteki hukukun öngördüğü süre içinde yanıtlanır. Gerekli başvuru usulünü izledikten sonra Kişisel Verileri Koruma Kurumuna veya yetkili başka bir denetim makamına şikâyette bulunabilirsiniz.",
      ],
    },
    {
      id: "children",
      title: "13. Çocuklar ve hukuki ehliyet",
      paragraphs: [
        "AVL Network, yürürlükteki hukuka göre bu metinleri geçerli biçimde kabul edemeyen veya gerekli izni veremeyen bir çocuktan kişisel veri istemek amacıyla tasarlanmamıştır. Küçükler, gerektiği durumlarda yalnızca ebeveyn veya yasal vasinin izni ve gözetimiyle hizmeti kullanabilir. Bir çocuğun geçerli izin olmadan veri verdiğini düşünen vasi Destek'e başvurmalıdır.",
      ],
    },
    {
      id: "changes-contact",
      title: "14. Değişiklikler ve iletişim",
      paragraphs: [
        "Hizmet, sağlayıcılar, hukuki gereklilikler veya işleme uygulamaları değiştiğinde bu metin güncellenebilir. Revizyon ve yürürlük tarihi üst bölümde yer alır. Esaslı değişiklikler, gerektiği ölçüde yürürlüğe girmeden önce veya yürürlük sırasında uygun internet sitesi, hesap veya servis bildirimiyle sunulur.",
        "Gizlilik soruları, erişim veya silme talepleri, itirazlar ve şikâyetler için Destek sayfasını kullanın. Yalnızca hesabı ve talebi belirlemek için gereken bilgiyi ekleyin; parola, refresh token, kurtarma kodu veya authenticator sırrı göndermeyin.",
      ],
    },
  ],
};

const termsEn: LegalDocumentContent = {
  slug: "terms",
  eyebrow: "Legal and membership",
  title: "Terms of Use",
  description:
    "The rules of the agreement between you and AVL Network for using the website, pilot account, simulator clients, live network, radar, and support services.",
  revisionLabel: "Revision",
  revision: "1.0",
  effectiveLabel: "Effective",
  effectiveDate: "1 August 2026",
  statusLabel: "Terms status",
  currentLabel: "Current",
  contentsLabel: "On this page",
  noticeTitle: "Important simulation-only notice",
  notice:
    "AVL Network is an entertainment and flight-simulation service. It is not a real-world air navigation, air traffic control, dispatch, weather, emergency, or safety service. Never use AVL Network, its radar, flight plans, weather layers, clients, or community content for real-world aviation decisions.",
  relatedHref: "/privacy",
  relatedLabel: "Read the Privacy Policy",
  supportLabel: "Ask about these terms",
  sections: [
    {
      id: "acceptance",
      title: "1. Agreement and incorporated documents",
      paragraphs: [
        "These Terms of Use form an agreement between the person using AVL Network and AVL Network, operated through aviation-lounge.com under the Aviation Lounge name. By creating an account and selecting the acceptance control, you confirm that you have read and agree to these Terms and the current Network Rules and acknowledge the Privacy Policy.",
        "The Network Rules, Privacy Policy, client release notices, and feature-specific notices are incorporated where relevant. If documents conflict, mandatory law prevails, then a feature-specific notice for that feature, then these Terms, then the Network Rules unless the context requires otherwise.",
      ],
    },
    {
      id: "eligibility",
      title: "2. Eligibility and authority",
      bullets: [
        "You must have the legal capacity to enter this agreement or use the service with valid permission and supervision from a parent or legal guardian where required.",
        "You must provide accurate, current registration information and use a permanent email address you control.",
        "You may not register for a suspended person, impersonate another person, evade an enforcement action, or create unauthorized duplicate accounts.",
        "If you use AVL Network for an organization or community, you confirm that you have authority to act for it; your personal pilot account remains your responsibility.",
      ],
    },
    {
      id: "account",
      title: "3. Account, Pilot ID, and security",
      paragraphs: [
        "Each eligible person should maintain one account unless AVL Network expressly authorizes another arrangement. The Pilot ID is a permanent service identifier and is not proof of a real-world license, qualification, identity document, employment, or membership in any aviation authority.",
        "You are responsible for your password, verified email, active sessions, authenticator and recovery material, and devices used to access the account. Do not share credentials or allow another person to operate under your identity. Notify Support promptly if you suspect compromise. AVL Network may revoke sessions, require verification, or temporarily restrict access to protect the account and service.",
      ],
    },
    {
      id: "license-and-clients",
      title: "4. Permission to use the service and client software",
      paragraphs: [
        "Subject to these Terms, AVL Network grants you a limited, personal, revocable, non-exclusive, non-transferable permission to access the service and use official AVLpilot or AVLxPilot builds for flight simulation. This permission does not transfer ownership of software, branding, content, protocols, or service infrastructure.",
        "You must use a supported client version when a minimum-version policy applies. Test or pre-release builds may be unsigned, incomplete, unstable, or automatically updated and may require a simulator or plugin restart. You are responsible for reviewing release warnings, keeping a safe backup of local configuration, and obtaining simulator, operating-system, model-library, or third-party licenses separately.",
      ],
    },
    {
      id: "acceptable-use",
      title: "5. Acceptable use",
      bullets: [
        "Follow the current Network Rules, reasonable staff instructions, and applicable law.",
        "Use a callsign, aircraft identity, flight plan, and simulator state that accurately represent the simulated operation and do not mislead or impersonate others.",
        "Do not harass, threaten, discriminate, publish unlawful content, reveal another person's private data, or disrupt another user's experience.",
        "Do not attack, scan, scrape at abusive volume, reverse engineer protected credentials, bypass rate limits, interfere with WebSocket traffic, exploit defects, distribute malware, or attempt unauthorized access.",
        "Do not automate account creation, evade duplicate-account controls, falsify device or telemetry proofs, manipulate statistics, or connect bots without prior written authorization.",
        "Do not use AVL Network branding, downloads, model assets, or user data for commercial resale, training an unrelated dataset, or creating a competing directory without permission.",
      ],
    },
    {
      id: "flight-operations",
      title: "6. Flight plans, live sessions, and radar",
      paragraphs: [
        "You are responsible for the accuracy and appropriateness of submitted flight plans and live telemetry. A FILED plan, callsign, aircraft type, airline code, registration, livery, position, radio state, and operational status may be distributed to other clients and shown on public radar while connected.",
        "Network records and statistics are generated from submitted plans and simulator/client telemetry. Packet loss, client faults, scenery elevation, model libraries, or third-party data can cause delay, mismatch, interpolation, or inaccurate display. Radar and history are informational simulation features, not authoritative tracking records.",
      ],
    },
    {
      id: "user-content",
      title: "7. User content and permissions",
      paragraphs: [
        "You retain any rights you hold in profile text, support messages, uploaded images, flight-plan remarks, and other content you submit. You grant AVL Network a worldwide, non-exclusive, royalty-free permission to host, copy, process, transmit, display, adapt for technical formatting, and retain that content only as needed to operate, secure, support, and improve the service or comply with law.",
        "You confirm that you have the rights and permissions needed for submitted content and that it does not infringe privacy, copyright, trademark, confidentiality, or other rights. AVL Network may remove, restrict, or preserve content where reasonably necessary for rules enforcement, security, legal compliance, or dispute handling.",
      ],
    },
    {
      id: "privacy",
      title: "8. Privacy and public visibility",
      paragraphs: [
        "The Privacy Policy explains personal-data processing. Live network participation requires operational traffic sharing. Separate Settings control whether your public profile is discoverable and whether aggregate statistics or completed flight history appears publicly. Core security, account, and live-session processing cannot be disabled while using the corresponding service.",
        "Respect other users' data. Information visible on radar or a profile is provided for participation in AVL Network and does not authorize mass collection, stalking, doxxing, resale, unrelated profiling, or publication outside the service.",
      ],
    },
    {
      id: "third-parties",
      title: "9. Third-party software, data, and services",
      paragraphs: [
        "AVL Network may interoperate with Microsoft Flight Simulator, X-Plane, X-Plane Plugin SDK, XPMP2, X-CSL, SimBrief, OpenWeather, DB-IP, email delivery, object storage, maps, operating systems, and distribution tools. Those products are controlled by their respective owners and may impose separate terms, licenses, privacy notices, availability limits, or charges.",
        "AVL Network does not guarantee third-party accuracy, compatibility, continued availability, model or livery coverage, or permission to use third-party assets. You must obtain and follow the licenses for your simulator, plugins, aircraft, scenery, models, liveries, and other components.",
      ],
    },
    {
      id: "updates-availability",
      title: "10. Updates, maintenance, and service changes",
      paragraphs: [
        "AVL Network may update APIs, clients, protocols, features, limits, supported simulator versions, security requirements, or minimum client versions. A mandatory security or compatibility update may be required before reconnection. We may schedule maintenance or temporarily restrict a feature to deploy, investigate, recover, or protect the service.",
        "We aim to operate a reliable service but do not promise uninterrupted, error-free, or permanent availability. Test channels and pre-release clients may change more frequently. Features may be added, replaced, limited, or discontinued after reasonable notice where practicable, subject to mandatory rights.",
      ],
    },
    {
      id: "enforcement",
      title: "11. Suspension, termination, and appeals",
      paragraphs: [
        "AVL Network may warn, limit, disconnect, suspend, or terminate an account or network session when reasonably necessary to enforce these Terms or Network Rules, respond to abuse or security risk, comply with law, prevent harm, or protect infrastructure and users. Urgent action may occur without advance notice; otherwise notice and an opportunity to respond will be provided where practicable.",
        "You may stop using the service at any time and may request account deletion through Support. Some records may remain where law, security, fraud prevention, dispute handling, or legal claims require retention. To contest an enforcement or account-review decision, submit a concise appeal with relevant facts through Support.",
      ],
    },
    {
      id: "intellectual-property",
      title: "12. Intellectual property and feedback",
      paragraphs: [
        "AVL Network names, logos, interface, original content, software, documentation, and service technology are owned by AVL Network or its licensors and protected by applicable law. Open-source components remain governed by their own licenses. No trademark or branding license is granted except the limited display inherent in normal service use.",
        "If you voluntarily provide suggestions or defect reports, AVL Network may use them without restriction or payment, but this does not transfer ownership of pre-existing material included in the feedback. Do not submit confidential information you are not authorized to disclose.",
      ],
    },
    {
      id: "disclaimers-liability",
      title: "13. Disclaimers and limitation of liability",
      paragraphs: [
        "To the fullest extent permitted by law, the service and test software are provided on an ‘as available’ basis without a guarantee that data, traffic, models, liveries, weather, plans, statistics, downloads, or integrations will always be accurate, compatible, secure, or uninterrupted. You remain responsible for simulator safety, system backups, third-party software, internet connectivity, and how you use displayed information.",
        "To the fullest extent permitted by law, AVL Network is not liable for indirect, incidental, special, consequential, or purely economic loss arising from service interruption, lost local configuration, third-party failure, inaccurate simulation data, or unauthorized use outside the intended simulation purpose. Nothing in these Terms excludes liability or consumer/data-protection rights that cannot lawfully be excluded or limited.",
      ],
    },
    {
      id: "law-disputes",
      title: "14. Governing law and disputes",
      paragraphs: [
        "These Terms are governed by the laws of the Republic of Türkiye, without overriding mandatory consumer, data-protection, or jurisdiction rules that apply to you. Before formal proceedings, the parties should try in good faith to resolve a dispute through Support and provide enough detail for review.",
        "A dispute that cannot be resolved informally may be brought before the competent courts, consumer bodies, data-protection authorities, or other authorities determined by mandatory law. No informal support process limits a non-waivable right or statutory deadline.",
      ],
    },
    {
      id: "changes-general",
      title: "15. Changes, severability, and contact",
      paragraphs: [
        "AVL Network may revise these Terms as the service or law changes. The revision and effective date appear above. Material changes will be announced through an appropriate service channel; where renewed acceptance is legally or operationally necessary, continued access may require it. Changes do not retroactively remove accrued mandatory rights.",
        "If one provision is unenforceable, it will be applied to the maximum lawful extent and the remaining provisions continue. Failure to enforce a provision once is not a permanent waiver. You may not transfer this agreement without permission; AVL Network may transfer it as part of a lawful reorganization or service transfer with appropriate notice and protection.",
        "Questions about these Terms should be submitted through the Support page. Do not include passwords, tokens, recovery codes, or unrelated personal data.",
      ],
    },
  ],
};

const termsTr: LegalDocumentContent = {
  slug: "terms",
  eyebrow: "Hukuk ve üyelik",
  title: "Kullanım Koşulları",
  description:
    "İnternet sitesi, pilot hesabı, simulator istemcileri, canlı network, radar ve destek hizmetlerini kullanırken sizinle AVL Network arasındaki sözleşmenin kuralları.",
  revisionLabel: "Revizyon",
  revision: "1.0",
  effectiveLabel: "Yürürlük",
  effectiveDate: "1 Ağustos 2026",
  statusLabel: "Koşulların durumu",
  currentLabel: "Güncel",
  contentsLabel: "Bu sayfada",
  noticeTitle: "Önemli: yalnızca simülasyon",
  notice:
    "AVL Network bir eğlence ve uçuş simülasyonu hizmetidir. Gerçek dünya hava seyrüseferi, hava trafik kontrolü, dispatch, hava durumu, acil durum veya emniyet hizmeti değildir. AVL Network'ü, radarını, flight plan'larını, hava durumu katmanlarını, istemcilerini veya topluluk içeriğini gerçek uçuş kararlarında kullanmayın.",
  relatedHref: "/privacy",
  relatedLabel: "Gizlilik Politikası'nı oku",
  supportLabel: "Koşulları sor",
  sections: [
    {
      id: "acceptance",
      title: "1. Sözleşme ve dahil edilen belgeler",
      paragraphs: [
        "Bu Kullanım Koşulları, AVL Network'ü kullanan kişi ile Aviation Lounge adı altında aviation-lounge.com üzerinden işletilen AVL Network arasındaki sözleşmeyi oluşturur. Hesap oluşturup kabul kontrolünü seçerek bu Koşulları ve güncel Network Kuralları'nı okuyup kabul ettiğinizi, Gizlilik Politikası hakkında bilgilendirildiğinizi onaylarsınız.",
        "Network Kuralları, Gizlilik Politikası, istemci release bildirimleri ve özelliğe özgü bildirimler ilgili oldukları ölçüde bu sözleşmeye dahildir. Belgeler çelişirse emredici hukuk, ardından ilgili özellik için özel bildirim, sonra bu Koşullar ve bağlam aksini gerektirmedikçe Network Kuralları uygulanır.",
      ],
    },
    {
      id: "eligibility",
      title: "2. Uygunluk ve yetki",
      bullets: [
        "Bu sözleşmeyi kurmak için hukuki ehliyete sahip olmalı veya gerektiğinde ebeveyn ya da yasal vasinin geçerli izni ve gözetimiyle hizmeti kullanmalısınız.",
        "Doğru ve güncel kayıt bilgileri ile kontrol ettiğiniz kalıcı bir e-posta adresi sağlamalısınız.",
        "Askıya alınmış bir kişi adına kayıt olamaz, başka birini taklit edemez, yaptırımdan kaçamaz veya izinsiz mükerrer hesap oluşturamazsınız.",
        "AVL Network'ü bir kuruluş veya topluluk adına kullanıyorsanız onu temsil etmeye yetkili olduğunuzu onaylarsınız; kişisel pilot hesabınız yine sizin sorumluluğunuzdadır.",
      ],
    },
    {
      id: "account",
      title: "3. Hesap, Pilot ID ve güvenlik",
      paragraphs: [
        "AVL Network açıkça başka düzenlemeye izin vermedikçe her uygun kişi tek hesap kullanmalıdır. Pilot ID kalıcı bir hizmet tanımlayıcısıdır; gerçek dünya lisansı, yeterlilik, kimlik belgesi, iş ilişkisi veya bir havacılık otoritesine üyelik kanıtı değildir.",
        "Parolanızdan, doğrulanmış e-postanızdan, aktif oturumlarınızdan, authenticator ve kurtarma materyalinizden ve erişimde kullanılan cihazlardan siz sorumlusunuz. Giriş bilgilerini paylaşmayın ve başka birinin kimliğinizle işlem yapmasına izin vermeyin. İhlal şüphesini hemen Destek'e bildirin. AVL Network hesabı ve hizmeti korumak için oturumları iptal edebilir, doğrulama isteyebilir veya erişimi geçici olarak kısıtlayabilir.",
      ],
    },
    {
      id: "license-and-clients",
      title: "4. Hizmet ve istemci yazılımını kullanma izni",
      paragraphs: [
        "Bu Koşullara bağlı olarak AVL Network, hizmete erişmeniz ve resmî AVLpilot veya AVLxPilot build'lerini uçuş simülasyonu için kullanmanız amacıyla sınırlı, kişisel, geri alınabilir, münhasır olmayan ve devredilemez izin verir. Bu izin yazılım, marka, içerik, protokol veya hizmet altyapısının mülkiyetini devretmez.",
        "Minimum sürüm policy'si varsa desteklenen istemci sürümünü kullanmalısınız. Test veya pre-release build'ler imzasız, eksik, kararsız veya otomatik güncellenen olabilir ve simulator/plugin restart gerektirebilir. Release uyarılarını incelemek, yerel yapılandırmayı güvenli yedeklemek ve simulator, işletim sistemi, model kütüphanesi veya üçüncü taraf lisanslarını ayrıca edinmek sizin sorumluluğunuzdadır.",
      ],
    },
    {
      id: "acceptable-use",
      title: "5. Kabul edilebilir kullanım",
      bullets: [
        "Güncel Network Kuralları'na, makul ekip talimatlarına ve yürürlükteki hukuka uyun.",
        "Simüle edilen operasyonu doğru yansıtan ve başkasını yanıltmayan callsign, aircraft identity, flight plan ve simulator durumu kullanın.",
        "Taciz, tehdit, ayrımcılık, hukuka aykırı içerik, başka kişinin özel verisini açıklama veya kullanıcı deneyimini bozma eyleminde bulunmayın.",
        "Saldırı, izinsiz tarama, kötüye kullanım hacminde scraping, korunan credential reverse engineering, rate limit aşma, WebSocket trafiğine müdahale, açık istismarı, zararlı yazılım dağıtımı veya yetkisiz erişim denemesi yapmayın.",
        "Hesap oluşturmayı otomatikleştirmeyin, mükerrer hesap kontrollerinden kaçmayın, cihaz veya telemetry kanıtını sahteleştirmeyin, istatistikleri manipüle etmeyin ve önceden yazılı izin olmadan bot bağlamayın.",
        "AVL Network markasını, indirmelerini, model varlıklarını veya kullanıcı verilerini izinsiz ticari satış, ilgisiz dataset eğitimi ya da rakip dizin oluşturma için kullanmayın.",
      ],
    },
    {
      id: "flight-operations",
      title: "6. Flight plan, canlı oturum ve radar",
      paragraphs: [
        "Gönderilen flight plan ve canlı telemetry'nin doğruluğundan ve uygunluğundan siz sorumlusunuz. FILED plan, callsign, uçak tipi, havayolu kodu, registration, livery, konum, radio state ve operasyonel durum bağlantı sırasında diğer istemcilere dağıtılabilir ve herkese açık radarda gösterilebilir.",
        "Network kayıtları ve istatistikler gönderilen planlar ile simulator/istemci telemetry'sinden üretilir. Paket kaybı, istemci arızası, scenery elevation, model kütüphanesi veya üçüncü taraf verisi gecikme, yanlış eşleşme, interpolation ya da hatalı görüntülemeye neden olabilir. Radar ve geçmiş bilgilendirici simülasyon özellikleridir; yetkili takip kaydı değildir.",
      ],
    },
    {
      id: "user-content",
      title: "7. Kullanıcı içeriği ve izinler",
      paragraphs: [
        "Profil metni, destek mesajı, yüklenen görsel, flight-plan remark ve gönderdiğiniz diğer içerikte sahip olduğunuz haklar sizde kalır. AVL Network'e bu içeriği yalnızca hizmeti işletmek, korumak, desteklemek ve iyileştirmek veya hukuka uymak için gerektiği ölçüde barındırma, kopyalama, işleme, iletme, gösterme, teknik format için uyarlama ve saklama konusunda dünya çapında, münhasır olmayan ve bedelsiz izin verirsiniz.",
        "Gönderilen içerik için gerekli hak ve izinlere sahip olduğunuzu, gizlilik, telif, marka, sır veya başka hakkı ihlal etmediğini onaylarsınız. AVL Network kural uygulaması, güvenlik, hukuki uyum veya uyuşmazlık için makul ölçüde gerekli olduğunda içeriği kaldırabilir, kısıtlayabilir veya koruyabilir.",
      ],
    },
    {
      id: "privacy",
      title: "8. Gizlilik ve herkese açık görünürlük",
      paragraphs: [
        "Gizlilik Politikası kişisel veri işlemeyi açıklar. Canlı network katılımı operasyonel trafik paylaşımı gerektirir. Ayarlar; herkese açık profilinizin bulunabilirliğini, toplu istatistik veya tamamlanan uçuş geçmişinin görünmesini ayrı ayrı yönetir. Temel güvenlik, hesap ve canlı oturum işlemleri, ilgili hizmet kullanılırken kapatılamaz.",
        "Diğer kullanıcıların verilerine saygı gösterin. Radar veya profilde görünen bilgi AVL Network'e katılım içindir; toplu veri toplama, takip, doxxing, satış, ilgisiz profilleme veya hizmet dışında yayınlama izni vermez.",
      ],
    },
    {
      id: "third-parties",
      title: "9. Üçüncü taraf yazılım, veri ve hizmetler",
      paragraphs: [
        "AVL Network; Microsoft Flight Simulator, X-Plane, X-Plane Plugin SDK, XPMP2, X-CSL, SimBrief, OpenWeather, DB-IP, e-posta gönderimi, object storage, haritalar, işletim sistemleri ve dağıtım araçlarıyla çalışabilir. Bunlar kendi sahiplerinin kontrolündedir ve ayrı koşul, lisans, gizlilik metni, kullanılabilirlik sınırı veya ücret uygulayabilir.",
        "AVL Network üçüncü taraf doğruluğunu, uyumluluğunu, devamlılığını, model/livery kapsamını veya üçüncü taraf varlıklarını kullanma iznini garanti etmez. Simulator, plugin, aircraft, scenery, model, livery ve diğer bileşenlerin lisanslarını edinmek ve uygulamak sizin sorumluluğunuzdadır.",
      ],
    },
    {
      id: "updates-availability",
      title: "10. Güncellemeler, bakım ve hizmet değişiklikleri",
      paragraphs: [
        "AVL Network API'leri, istemcileri, protokolleri, özellikleri, sınırları, desteklenen simulator sürümlerini, güvenlik gerekliliklerini veya minimum istemci sürümünü güncelleyebilir. Yeniden bağlanmadan önce zorunlu güvenlik veya uyumluluk güncellemesi gerekebilir. Deploy, inceleme, kurtarma veya koruma için planlı bakım yapabilir ya da özelliği geçici kısıtlayabiliriz.",
        "Güvenilir hizmet hedefleriz ancak kesintisiz, hatasız veya kalıcı kullanılabilirlik sözü vermeyiz. Test kanalı ve pre-release istemciler daha sık değişebilir. Emredici haklara tabi olarak, uygulanabildiğinde makul bildirimle özellik eklenebilir, değiştirilebilir, sınırlandırılabilir veya sona erdirilebilir.",
      ],
    },
    {
      id: "enforcement",
      title: "11. Askıya alma, fesih ve itiraz",
      paragraphs: [
        "AVL Network bu Koşulları veya Network Kuralları'nı uygulamak, kötüye kullanım ya da güvenlik riskine karşılık vermek, hukuka uymak, zararı önlemek veya altyapı ve kullanıcıları korumak için makul ölçüde gerektiğinde hesabı ya da network oturumunu uyarabilir, sınırlandırabilir, disconnect edebilir, askıya alabilir veya feshedebilir. Acil işlem önceden bildirim olmadan yapılabilir; diğer hâllerde uygulanabildiğinde bildirim ve yanıt fırsatı sunulur.",
        "Hizmeti kullanmayı istediğiniz zaman bırakabilir ve Destek üzerinden hesap silme isteyebilirsiniz. Kanun, güvenlik, dolandırıcılık önleme, uyuşmazlık veya hukuki hak nedeniyle bazı kayıtlar kalabilir. Yaptırım veya hesap incelemesine itiraz için ilgili gerçekleri içeren kısa başvuruyu Destek'e gönderin.",
      ],
    },
    {
      id: "intellectual-property",
      title: "12. Fikrî mülkiyet ve geri bildirim",
      paragraphs: [
        "AVL Network adları, logoları, arayüzü, özgün içeriği, yazılımı, dokümantasyonu ve hizmet teknolojisi AVL Network veya lisans verenlerine aittir ve hukukla korunur. Açık kaynak bileşenler kendi lisanslarına tabidir. Normal kullanımın gerektirdiği sınırlı gösterim dışında marka lisansı verilmez.",
        "Gönüllü öneri veya hata raporu verirseniz AVL Network bunları kısıtlama veya ödeme olmadan kullanabilir; bu, geri bildirimde bulunan önceden mevcut materyalin mülkiyetini devretmez. Açıklamaya yetkili olmadığınız gizli bilgiyi göndermeyin.",
      ],
    },
    {
      id: "disclaimers-liability",
      title: "13. Feragatler ve sorumluluğun sınırı",
      paragraphs: [
        "Hukukun izin verdiği en geniş ölçüde hizmet ve test yazılımı ‘mevcut olduğu şekliyle’ sunulur; veri, trafik, model, livery, hava durumu, plan, istatistik, indirme veya entegrasyonun her zaman doğru, uyumlu, güvenli ya da kesintisiz olacağı garanti edilmez. Simulator güvenliği, sistem yedeği, üçüncü taraf yazılımı, internet bağlantısı ve gösterilen bilgiyi kullanma sorumluluğu sizdedir.",
        "Hukukun izin verdiği en geniş ölçüde AVL Network; hizmet kesintisi, kayıp yerel yapılandırma, üçüncü taraf arızası, hatalı simülasyon verisi veya amaç dışı yetkisiz kullanımdan doğan dolaylı, arızi, özel, sonuçsal ya da salt ekonomik zarardan sorumlu değildir. Bu Koşullar hukuken dışlanamayan sorumluluğu veya tüketici/veri koruma hakkını ortadan kaldırmaz.",
      ],
    },
    {
      id: "law-disputes",
      title: "14. Uygulanacak hukuk ve uyuşmazlık",
      paragraphs: [
        "Bu Koşullar, hakkınızda geçerli emredici tüketici, veri koruma veya yargı kurallarını bertaraf etmeden Türkiye Cumhuriyeti hukukuna tabidir. Resmî süreçten önce taraflar uyuşmazlığı Destek üzerinden iyi niyetle çözmeye çalışmalı ve inceleme için yeterli ayrıntı sağlamalıdır.",
        "Uzlaşmayla çözülemeyen uyuşmazlık, emredici hukukun belirlediği yetkili mahkeme, tüketici mercii, veri koruma otoritesi veya diğer makama götürülebilir. Gayriresmî destek süreci vazgeçilemez hakkı veya kanuni süreyi kısıtlamaz.",
      ],
    },
    {
      id: "changes-general",
      title: "15. Değişiklikler, bölünebilirlik ve iletişim",
      paragraphs: [
        "AVL Network hizmet veya hukuk değiştikçe bu Koşulları yenileyebilir. Revizyon ve yürürlük tarihi yukarıdadır. Esaslı değişiklik uygun hizmet kanalıyla duyurulur; yenilenmiş kabul hukuken veya operasyonel olarak gerekliyse erişim buna bağlanabilir. Değişiklikler kazanılmış emredici hakları geriye dönük kaldırmaz.",
        "Bir hüküm uygulanamazsa hukuken mümkün olan en geniş ölçüde uygulanır ve kalan hükümler devam eder. Bir hükmün bir defa uygulanmaması kalıcı feragat değildir. Bu sözleşmeyi izinsiz devredemezsiniz; AVL Network uygun bildirim ve korumayla hukuka uygun yeniden yapılanma veya hizmet devrinin parçası olarak devredebilir.",
        "Koşullar hakkındaki sorular Destek sayfasından iletilmelidir. Parola, token, kurtarma kodu veya ilgisiz kişisel veri eklemeyin.",
      ],
    },
  ],
};

export const legalDocuments = {
  en: { privacy: privacyEn, terms: termsEn },
  tr: { privacy: privacyTr, terms: termsTr },
} as const;

export function getLegalLocale(locale: string): LegalLocale {
  return locale === "tr" ? "tr" : "en";
}
