/**
 * Database topik & pasangan kata/kalimat bawaan untuk Undercover Tim.
 * Setiap pasangan berisi [wordA, wordB]. Saat ronde dimulai, sistem
 * mengacak kata mana yang diterima Warga dan mana yang diterima Undercover.
 */

const CATEGORY_EMOJIS = [
  "☕", "🍜", "💼", "💬", "💻", "✈️", "🎬", "⚽", "🛵", "🎭",
  "🎮", "📚", "🏠", "🎉", "🎵", "🌿", "🐶", "🧪", "🎓", "💰",
  "🛒", "🧠", "⚡", "🔥", "🎯", "🧩", "📸", "🏖️", "🌙", "❤️"
];

const DEFAULT_CATEGORIES = [
  {
    id: "makanan-minuman",
    name: "Makanan & Minuman",
    emoji: "🍜",
    type: "kata",
    description: "Kuliner Nusantara, jajanan, dan minuman favorit sehari-hari.",
    builtin: true,
    pairs: [
      { id: "mm-1", a: "Nasi goreng", b: "Mie goreng" },
      { id: "mm-2", a: "Bakso", b: "Mie ayam" },
      { id: "mm-3", a: "Rendang", b: "Semur" },
      { id: "mm-4", a: "Sate ayam", b: "Ayam bakar" },
      { id: "mm-5", a: "Es teh manis", b: "Es jeruk" },
      { id: "mm-6", a: "Kopi susu", b: "Latte" },
      { id: "mm-7", a: "Martabak manis", b: "Martabak telur" },
      { id: "mm-8", a: "Gado-gado", b: "Ketoprak" },
      { id: "mm-9", a: "Soto ayam", b: "Bubur ayam" },
      { id: "mm-10", a: "Pisang goreng", b: "Bakwan" },
      { id: "mm-11", a: "Cokelat", b: "Vanila" },
      { id: "mm-12", a: "Sushi", b: "Ramen" },
      { id: "mm-13", a: "Pizza", b: "Burger" },
      { id: "mm-14", a: "Sambal terasi", b: "Sambal matah" },
      { id: "mm-15", a: "Donat", b: "Croissant" },
      { id: "mm-16", a: "Es krim", b: "Gelato" }
    ]
  },
  {
    id: "kantor-tim",
    name: "Kantor & Kerja Tim",
    emoji: "💼",
    type: "kata",
    description: "Dunia kerja, rapat, budaya startup, dan rutinitas kantor.",
    builtin: true,
    pairs: [
      { id: "kt-1", a: "Rapat mingguan", b: "Standup harian" },
      { id: "kt-2", a: "Work from home", b: "Work from office" },
      { id: "kt-3", a: "Email", b: "Chat kantor" },
      { id: "kt-4", a: "Deadline", b: "Lembur" },
      { id: "kt-5", a: "Gaji", b: "Bonus" },
      { id: "kt-6", a: "Cuti tahunan", b: "Izin sakit" },
      { id: "kt-7", a: "Karyawan tetap", b: "Anak magang" },
      { id: "kt-8", a: "Revisi kecil", b: "Ganti konsep" },
      { id: "kt-9", a: "Presentasi", b: "Pitching" },
      { id: "kt-10", a: "Spreadsheet", b: "Slide deck" },
      { id: "kt-11", a: "KPI", b: "OKR" },
      { id: "kt-12", a: "Interview", b: "Onboarding" },
      { id: "kt-13", a: "Resign", b: "Mutasi" },
      { id: "kt-14", a: "Brainstorming", b: "Evaluasi" },
      { id: "kt-15", a: "Proyek baru", b: "Proyek dadakan" },
      { id: "kt-16", a: "Kopi kantor", b: "Air galon pantry" }
    ]
  },
  {
    id: "kalimat-situasi",
    name: "Kalimat & Situasi",
    emoji: "💬",
    type: "kalimat",
    description: "Mode kalimat pendek dan situasi lucu yang relatable untuk tim.",
    builtin: true,
    pairs: [
      { id: "ks-1", a: "Lupa mute mic saat rapat online", b: "Salah kirim pesan ke grup kantor" },
      { id: "ks-2", a: "Bangun kesiangan di hari Senin", b: "Terjebak macet parah pagi hari" },
      { id: "ks-3", a: "Pura-pura sibuk saat bos lewat", b: "Matikan kamera saat rapat Zoom" },
      { id: "ks-4", a: "Baterai HP tinggal satu persen", b: "Lupa bawa dompet saat bayar" },
      { id: "ks-5", a: "Janji mulai diet besok pagi", b: "Janji tidur lebih awal malam ini" },
      { id: "ks-6", a: "Menunggu balasan chat gebetan", b: "Menunggu kurir paket tiba" },
      { id: "ks-7", a: "Laptop hang sebelum klik save", b: "WiFi mati tepat saat presentasi" },
      { id: "ks-8", a: "Sudah siap pergi tapi batal mendadak", b: "Teman bilang otw padahal baru bangun" },
      { id: "ks-9", a: "Niat beli satu barang jadi belanja banyak", b: "Masuk toko cuma lihat-lihat saja" },
      { id: "ks-10", a: "Lupa nama orang yang baru dikenalkan", b: "Menyapa orang yang ternyata salah kenal" },
      { id: "ks-11", a: "Makan siang terlalu banyak jadi ngantuk", b: "Minum kopi sore malah tidak bisa tidur" },
      { id: "ks-12", a: "Rapat selesai tapi tidak ada kesimpulan", b: "Rapat dua jam padahal bisa lewat chat" },
      { id: "ks-13", a: "Menunda kerjaan sampai mendekati tenggat", b: "Mengerjakan revisi tepat jam pulang" },
      { id: "ks-14", a: "Salah naik transportasi umum", b: "Ketinggalan kereta di detik terakhir" }
    ]
  },
  {
    id: "sehari-hari",
    name: "Sehari-hari",
    emoji: "☕",
    type: "kata",
    description: "Benda, rutinitas, dan kebiasaan umum yang dekat dengan semua orang.",
    builtin: true,
    pairs: [
      { id: "sh-1", a: "Sikat gigi", b: "Benang gigi" },
      { id: "sh-2", a: "Payung", b: "Jas hujan" },
      { id: "sh-3", a: "Lift", b: "Eskalator" },
      { id: "sh-4", a: "Bantal", b: "Guling" },
      { id: "sh-5", a: "Sandal jepit", b: "Sepatu kets" },
      { id: "sh-6", a: "Kipas angin", b: "AC" },
      { id: "sh-7", a: "Cermin", b: "Kaca jendela" },
      { id: "sh-8", a: "Dompet", b: "Tas selempang" },
      { id: "sh-9", a: "Kunci rumah", b: "Kartu akses" },
      { id: "sh-10", a: "Sabun mandi", b: "Sampo" },
      { id: "sh-11", a: "Kompor gas", b: "Rice cooker" },
      { id: "sh-12", a: "Jam tangan", b: "Jam dinding" },
      { id: "sh-13", a: "Pulpen", b: "Pensil" },
      { id: "sh-14", a: "Gelas", b: "Botol minum" },
      { id: "sh-15", a: "Kacamata baca", b: "Kacamata hitam" }
    ]
  },
  {
    id: "teknologi-digital",
    name: "Teknologi & Digital",
    emoji: "💻",
    type: "kata",
    description: "Aplikasi, gadget, internet, dan istilah digital modern.",
    builtin: true,
    pairs: [
      { id: "td-1", a: "WiFi", b: "Paket data" },
      { id: "td-2", a: "Instagram", b: "TikTok" },
      { id: "td-3", a: "WhatsApp", b: "Telegram" },
      { id: "td-4", a: "Password", b: "PIN" },
      { id: "td-5", a: "Dark mode", b: "Light mode" },
      { id: "td-6", a: "Keyboard", b: "Mouse" },
      { id: "td-7", a: "Laptop", b: "Tablet" },
      { id: "td-8", a: "Charger", b: "Power bank" },
      { id: "td-9", a: "PDF", b: "Word" },
      { id: "td-10", a: "Notifikasi", b: "Alarm" },
      { id: "td-11", a: "Screenshot", b: "Rekam layar" },
      { id: "td-12", a: "Bluetooth", b: "AirDrop" },
      { id: "td-13", a: "Google Maps", b: "Waze" },
      { id: "td-14", a: "Backup", b: "Reset pabrik" }
    ]
  },
  {
    id: "wisata-tempat",
    name: "Wisata & Tempat",
    emoji: "✈️",
    type: "kata",
    description: "Destinasi liburan, penginapan, dan tempat hangout favorit.",
    builtin: true,
    pairs: [
      { id: "wt-1", a: "Pantai", b: "Gunung" },
      { id: "wt-2", a: "Hotel", b: "Villa" },
      { id: "wt-3", a: "Bali", b: "Lombok" },
      { id: "wt-4", a: "Bandara", b: "Stasiun" },
      { id: "wt-5", a: "Bioskop", b: "Konser" },
      { id: "wt-6", a: "Kafe", b: "Restoran" },
      { id: "wt-7", a: "Mall", b: "Pasar malam" },
      { id: "wt-8", a: "Perpustakaan", b: "Toko buku" },
      { id: "wt-9", a: "Kolam renang", b: "Air terjun" },
      { id: "wt-10", a: "Museum", b: "Galeri seni" },
      { id: "wt-11", a: "Yogyakarta", b: "Bandung" },
      { id: "wt-12", a: "Camping", b: "Glamping" },
      { id: "wt-13", a: "Taman kota", b: "Alun-alun" }
    ]
  },
  {
    id: "hiburan-pop",
    name: "Hiburan & Pop Culture",
    emoji: "🎬",
    type: "kata",
    description: "Film, musik, series, game, dan aktivitas hiburan.",
    builtin: true,
    pairs: [
      { id: "hp-1", a: "Netflix", b: "YouTube" },
      { id: "hp-2", a: "Anime", b: "Drama Korea" },
      { id: "hp-3", a: "Podcast", b: "Radio" },
      { id: "hp-4", a: "Karaoke", b: "Nongkrong" },
      { id: "hp-5", a: "Film horor", b: "Film thriller" },
      { id: "hp-6", a: "Komik", b: "Novel" },
      { id: "hp-7", a: "Spoiler", b: "Trailer" },
      { id: "hp-8", a: "Gitar", b: "Ukulele" },
      { id: "hp-9", a: "Board game", b: "Kartu UNO" },
      { id: "hp-10", a: "Playlist santai", b: "Playlist kerja" },
      { id: "hp-11", a: "Stand-up comedy", b: "Acara kuis" },
      { id: "hp-12", a: "Binge watching", b: "Marathon baca" }
    ]
  },
  {
    id: "olahraga-hobi",
    name: "Olahraga & Hobi",
    emoji: "⚽",
    type: "kata",
    description: "Aktivitas fisik, permainan kompetitif, dan hobi akhir pekan.",
    builtin: true,
    pairs: [
      { id: "oh-1", a: "Sepak bola", b: "Futsal" },
      { id: "oh-2", a: "Badminton", b: "Tenis meja" },
      { id: "oh-3", a: "Jogging", b: "Jalan santai" },
      { id: "oh-4", a: "Yoga", b: "Pilates" },
      { id: "oh-5", a: "Catur", b: "Monopoli" },
      { id: "oh-6", a: "Berenang", b: "Snorkeling" },
      { id: "oh-7", a: "Fotografi", b: "Videografi" },
      { id: "oh-8", a: "Memasak", b: "Baking" },
      { id: "oh-9", a: "Berkebun", b: "Memelihara ikan" },
      { id: "oh-10", a: "Bersepeda", b: "Skateboard" },
      { id: "oh-11", a: "Gym", b: "Kalistenik" },
      { id: "oh-12", a: "Mendaki", b: "Lari lintas alam" }
    ]
  },
  {
    id: "transportasi",
    name: "Transportasi & Jalanan",
    emoji: "🛵",
    type: "kata",
    description: "Kendaraan, aturan lalu lintas, dan perjuangan komuter.",
    builtin: true,
    pairs: [
      { id: "tr-1", a: "Ojek online", b: "Taksi online" },
      { id: "tr-2", a: "KRL", b: "MRT" },
      { id: "tr-3", a: "Sepeda motor", b: "Sepeda listrik" },
      { id: "tr-4", a: "Helm", b: "Sabuk pengaman" },
      { id: "tr-5", a: "Lampu merah", b: "Polisi tidur" },
      { id: "tr-6", a: "Jalan tol", b: "Jalan tikus" },
      { id: "tr-7", a: "Bus kota", b: "Angkot" },
      { id: "tr-8", a: "Kapal feri", b: "Pesawat" },
      { id: "tr-9", a: "SPBU", b: "Rest area" },
      { id: "tr-10", a: "Ganjil genap", b: "Satu arah" },
      { id: "tr-11", a: "Parkir paralel", b: "Parkir mundur" },
      { id: "tr-12", a: "Klakson", b: "Lampu sein" }
    ]
  },
  {
    id: "sifat-perasaan",
    name: "Sifat & Perasaan",
    emoji: "🎭",
    type: "kata",
    description: "Emosi, kepribadian, dan suasana hati yang menantang untuk dideskripsikan.",
    builtin: true,
    pairs: [
      { id: "sp-1", a: "Gugup", b: "Takut" },
      { id: "sp-2", a: "Iri", b: "Cemburu" },
      { id: "sp-3", a: "Percaya diri", b: "Sombong" },
      { id: "sp-4", a: "Introvert", b: "Pemalu" },
      { id: "sp-5", a: "Bosan", b: "Mengantuk" },
      { id: "sp-6", a: "Sabar", b: "Pasrah" },
      { id: "sp-7", a: "Rajin", b: "Ambisius" },
      { id: "sp-8", a: "Hemat", b: "Pelit" },
      { id: "sp-9", a: "Perfeksionis", b: "Overthinking" },
      { id: "sp-10", a: "Romantis", b: "Bucin" },
      { id: "sp-11", a: "Penasaran", b: "Kepo" },
      { id: "sp-12", a: "Tegas", b: "Galak" }
    ]
  }
];
