const express = require("express");
const path = require("path");
const http = require("http");
const socketIo = require("socket.io");
const hbs = require("hbs");
const mongoose = require("mongoose");
const cron = require("node-cron");
const moment = require("moment");
require("dotenv").config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// -------------------- Models --------------------

// 1. Product Manager (input.hbs)
const productManagerSchema = new mongoose.Schema({
  productType: { type: String, required: true },
  quantity: { type: Number, required: true },
  createdAt: { type: Date, default: Date.now }
});
const ProductManager = mongoose.model("ProductManager", productManagerSchema);

// 2. Incoming Products (kesimXona.hbs)
const incomingProductSchema = new mongoose.Schema({
  modelName: String,
  variant: String,
  orderNumber: String,
  quantity: Number,
  hasAccessory: Boolean,
  imageData: String,
  date: { type: Date, default: Date.now }
});
const IncomingProduct = mongoose.model("IncomingProduct", incomingProductSchema);

// 3. Expenses (chiqim.hbs)
const expenseSchema = new mongoose.Schema({
  band: String,
  modelName: String,
  variant: String,
  orderNumber: String,
  quantity: Number,
  date: { type: Date, default: Date.now }
});
const Expense = mongoose.model("Expense", expenseSchema);

// 4. Staff
const staffSchema = new mongoose.Schema({
  fullName: String,
  role: { type: String, enum: ["band", "upakovka", "dazmol", "general"] },
  bandNumber: String,
  phone: String,
  hireDate: Date,
  photo: String
});
const Staff = mongoose.model("Staff", staffSchema);

// 5. Attendance (kengaytirilgan)
const attendanceSchema = new mongoose.Schema({
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Staff", required: true },
  date: { type: String, required: true }, // YYYY-MM-DD
  checkIn: Date,
  checkOut: Date,
  lateMinutes: { type: Number, default: 0 },
  extraWorkMinutes: { type: Number, default: 0 },
  workDurationMinutes: { type: Number, default: 0 },
  autoCheckedOut: { type: Boolean, default: false }
});
attendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });
const Attendance = mongoose.model("Attendance", attendanceSchema);

// 6. Machines
const machineSchema = new mongoose.Schema({
  name: String,
  model: String,
  serial: String,
  createdAt: { type: Date, default: Date.now }
});
const Machine = mongoose.model("Machine", machineSchema);

// 7. Accessories
const accessorySchema = new mongoose.Schema({
  productName: String,
  code: String,
  quantity: Number,
  kg: Number,
  meters: Number,
  createdAt: { type: Date, default: Date.now }
});
const Accessory = mongoose.model("Accessory", accessorySchema);

// -------------------- Middleware --------------------
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, "public")));

app.set("view engine", "hbs");
app.set("views", path.join(__dirname, "views"));
hbs.registerPartials(path.join(__dirname, "views/partials"));
hbs.registerHelper("eq", (a, b) => a === b);

// -------------------- Helper: Clean old index --------------------
async function cleanupIndexes() {
  try {
    await mongoose.connection.db.collection('attendances').dropIndex('workerId_1_date_1');
    console.log('Eski indeks (workerId_1_date_1) o‘chirildi');
  } catch (err) {
    // indeks mavjud emas – xato emas
  }
  try {
    await Attendance.createIndexes();
    console.log('Attendance indekslari tayyor');
  } catch (err) {
    console.error('Indeks yaratish xatosi:', err);
  }
}

// -------------------- API Endpoints --------------------

// ---------- Product Manager ----------
app.get("/api/productmanager", async (req, res) => {
  const items = await ProductManager.find().sort({ createdAt: -1 });
  res.json(items);
});
app.post("/api/productmanager", async (req, res) => {
  const item = new ProductManager(req.body);
  await item.save();
  res.json(item);
});
app.put("/api/productmanager/:id", async (req, res) => {
  const item = await ProductManager.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(item);
});
app.delete("/api/productmanager/:id", async (req, res) => {
  await ProductManager.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// ---------- Incoming Products ----------
app.get("/api/incoming", async (req, res) => {
  const products = await IncomingProduct.find().sort({ date: -1 });
  res.json(products);
});
app.post("/api/incoming", async (req, res) => {
  const product = new IncomingProduct(req.body);
  await product.save();
  res.json(product);
});
app.put("/api/incoming/:id", async (req, res) => {
  const product = await IncomingProduct.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(product);
});
app.delete("/api/incoming/:id", async (req, res) => {
  await IncomingProduct.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// ---------- Expenses ----------
app.get("/api/expenses", async (req, res) => {
  const expenses = await Expense.find().sort({ date: -1 });
  res.json(expenses);
});
app.post("/api/expenses", async (req, res) => {
  const expense = new Expense(req.body);
  await expense.save();
  res.json(expense);
});
app.put("/api/expenses/:id", async (req, res) => {
  const expense = await Expense.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(expense);
});
app.delete("/api/expenses/:id", async (req, res) => {
  await Expense.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// ---------- Staff ----------
app.get("/api/staff", async (req, res) => {
  const staff = await Staff.find();
  res.json(staff);
});
app.post("/api/staff", async (req, res) => {
  const member = new Staff(req.body);
  await member.save();
  res.json(member);
});
app.put("/api/staff/:id", async (req, res) => {
  const member = await Staff.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(member);
});
app.delete("/api/staff/:id", async (req, res) => {
  await Staff.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// ---------- Attendance ----------
app.get("/api/attendance", async (req, res) => {
  const records = await Attendance.find().populate("employeeId").sort({ date: -1 });
  res.json(records);
});

app.post("/api/attendance", async (req, res) => {
  const { employeeId, date, checkIn, checkOut, lateMinutes, extraWorkMinutes } = req.body;
  let record = await Attendance.findOne({ employeeId, date });
  if (record) {
    if (checkIn !== undefined) record.checkIn = checkIn;
    if (checkOut !== undefined) record.checkOut = checkOut;
    if (lateMinutes !== undefined) record.lateMinutes = lateMinutes;
    if (extraWorkMinutes !== undefined) record.extraWorkMinutes = extraWorkMinutes;
    if (record.checkIn && record.checkOut) {
      const workMs = new Date(record.checkOut) - new Date(record.checkIn);
      record.workDurationMinutes = Math.floor(workMs / 60000);
    }
    await record.save();
    return res.json(record);
  } else {
    const newRecord = new Attendance({ employeeId, date, checkIn, checkOut, lateMinutes, extraWorkMinutes });
    if (newRecord.checkIn && newRecord.checkOut) {
      const workMs = new Date(newRecord.checkOut) - new Date(newRecord.checkIn);
      newRecord.workDurationMinutes = Math.floor(workMs / 60000);
    }
    await newRecord.save();
    return res.json(newRecord);
  }
});

app.put("/api/attendance/:id", async (req, res) => {
  const { checkIn, checkOut, lateMinutes, extraWorkMinutes } = req.body;
  const record = await Attendance.findById(req.params.id);
  if (!record) return res.status(404).json({ error: "Record not found" });
  if (checkIn !== undefined) record.checkIn = checkIn;
  if (checkOut !== undefined) record.checkOut = checkOut;
  if (lateMinutes !== undefined) record.lateMinutes = lateMinutes;
  if (extraWorkMinutes !== undefined) record.extraWorkMinutes = extraWorkMinutes;
  if (record.checkIn && record.checkOut) {
    const workMs = new Date(record.checkOut) - new Date(record.checkIn);
    record.workDurationMinutes = Math.floor(workMs / 60000);
  }
  await record.save();
  res.json(record);
});

app.delete("/api/attendance/:id", async (req, res) => {
  await Attendance.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

app.post("/api/attendance/:id/extra-work", async (req, res) => {
  const { minutes } = req.body;
  const record = await Attendance.findById(req.params.id);
  if (!record) return res.status(404).json({ error: "Record not found" });
  record.extraWorkMinutes = (record.extraWorkMinutes || 0) + minutes;
  await record.save();
  res.json(record);
});

// ---------- Machines ----------
app.get("/api/machines", async (req, res) => {
  const machines = await Machine.find();
  res.json(machines);
});
app.post("/api/machines", async (req, res) => {
  const machine = new Machine(req.body);
  await machine.save();
  res.json(machine);
});
app.put("/api/machines/:id", async (req, res) => {
  const machine = await Machine.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(machine);
});
app.delete("/api/machines/:id", async (req, res) => {
  await Machine.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// ---------- Accessories ----------
app.get("/api/accessories", async (req, res) => {
  const accessories = await Accessory.find();
  res.json(accessories);
});
app.post("/api/accessories", async (req, res) => {
  const accessory = new Accessory(req.body);
  await accessory.save();
  res.json(accessory);
});
app.put("/api/accessories/:id", async (req, res) => {
  const accessory = await Accessory.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(accessory);
});
app.delete("/api/accessories/:id", async (req, res) => {
  await Accessory.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// ---------- Stats Endpoint ----------
app.get("/api/stats/today", async (req, res) => {
  try {
    const todayStart = moment().startOf("day").toDate();
    const todayEnd = moment().endOf("day").toDate();

    const productManagerToday = await ProductManager.aggregate([
      { $match: { createdAt: { $gte: todayStart, $lte: todayEnd } } },
      { $group: { _id: "$productType", total: { $sum: "$quantity" } } }
    ]);
    const todayTotals = {};
    productManagerToday.forEach(g => { todayTotals[g._id] = g.total; });

    const bandTotals = await ProductManager.aggregate([
      { $match: { productType: { $regex: /^[0-9]+-band$/ } } },
      { $group: { _id: "$productType", total: { $sum: "$quantity" } } }
    ]);
    const bandTotalsObj = {};
    bandTotals.forEach(b => { bandTotalsObj[b._id] = b.total; });

    let topBand = null, topQty = 0;
    for (const [band, qty] of Object.entries(bandTotalsObj)) {
      if (qty > topQty) { topBand = band; topQty = qty; }
    }

    const upakovkaTotal = (await ProductManager.aggregate([
      { $match: { productType: "Upakovka" } },
      { $group: { _id: null, total: { $sum: "$quantity" } } }
    ]))[0]?.total || 0;
    const dazmolTotal = (await ProductManager.aggregate([
      { $match: { productType: "Dazmol" } },
      { $group: { _id: null, total: { $sum: "$quantity" } } }
    ]))[0]?.total || 0;

    const totalIncoming = (await IncomingProduct.aggregate([
      { $group: { _id: null, total: { $sum: "$quantity" } } }
    ]))[0]?.total || 0;
    const totalExpense = (await Expense.aggregate([
      { $group: { _id: null, total: { $sum: "$quantity" } } }
    ]))[0]?.total || 0;
    const availableWork = totalIncoming - totalExpense;

    const expenseToday = (await Expense.aggregate([
      { $match: { date: { $gte: todayStart, $lte: todayEnd } } },
      { $group: { _id: null, total: { $sum: "$quantity" } } }
    ]))[0]?.total || 0;

    const accessoriesCount = await Accessory.countDocuments();
    const totalStaff = await Staff.countDocuments();
    const todayStr = moment().format("YYYY-MM-DD");
    const attendances = await Attendance.find({ date: todayStr }).populate("employeeId");
    const presentCount = attendances.filter(a => a.checkIn).length;
    const lateCount = attendances.filter(a => a.checkIn && a.lateMinutes > 0).length;
    const absentCount = totalStaff - presentCount;
    const machinesCount = await Machine.countDocuments();

    res.json({
      todayTotals,
      upakovkaTotal,
      dazmolTotal,
      topBand,
      topBandQty: topQty,
      availableWork,
      expenseToday,
      accessoriesCount,
      totalStaff,
      presentCount,
      absentCount,
      lateCount,
      machinesCount
    });
  } catch (err) {
    console.error("Stats error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// -------------------- Avtomatik ketish (18:00) --------------------
cron.schedule("0 18 * * *", async () => {
  console.log("Avtomatik ketish ishga tushdi (18:00)");
  const today = moment().format("YYYY-MM-DD");
  const records = await Attendance.find({ date: today, checkOut: { $exists: false } });
  for (const record of records) {
    const now = new Date();
    record.checkOut = now;
    record.autoCheckedOut = true;
    if (record.checkIn) {
      const workMs = now - new Date(record.checkIn);
      record.workDurationMinutes = Math.floor(workMs / 60000);
    }
    await record.save();
    console.log(`${record.employeeId} avtomatik ketdi`);
  }
});

// -------------------- Socket.IO --------------------
let notes = [];
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);
  socket.emit("initial-notes", notes);
  socket.on("new-note", (note) => {
    const newNote = { id: Date.now(), text: note.text || "", date: new Date().toLocaleString("uz-UZ") };
    notes.unshift(newNote);
    io.emit("note-added", newNote);
  });
  socket.on("voice-chunk", (audioData) => socket.broadcast.emit("audio-stream", audioData));
  socket.on("stop-voice", () => socket.broadcast.emit("audio-stopped"));
  socket.on("delete-note", (noteId) => {
    notes = notes.filter(n => n.id !== noteId);
    io.emit("note-deleted", noteId);
  });
  socket.on("clear-all", () => {
    notes = [];
    io.emit("all-cleared");
  });
  socket.on("disconnect", () => console.log("Client disconnected"));
});

// -------------------- Announcements --------------------
function sendAnnouncement(type, data = {}) {
  io.emit("announcement", { type, ...data });
}
cron.schedule("50 7 * * *", () => sendAnnouncement("warning", { message: "Ish boshlanishiga 10 daqiqa qoldi!" }));
cron.schedule("55 7 * * *", () => sendAnnouncement("warning", { message: "Ish boshlanishiga 5 daqiqa qoldi!" }));
cron.schedule("0 8 * * *", () => sendAnnouncement("warning", { message: "Ish boshlandi!" }));
cron.schedule("0 12 * * *", () => sendAnnouncement("metro", { duration: 1000 }));
cron.schedule("0 13 * * *", () => sendAnnouncement("metro", { duration: 1000 }));
cron.schedule("0 18 * * *", () => {
  let count = 0;
  const interval = setInterval(() => {
    sendAnnouncement("metro", { duration: 500 });
    if (++count >= 12) clearInterval(interval);
  }, 5000);
});

// -------------------- Google TTS Proxy --------------------
app.post("/api/tts-google", (req, res) => {
  const { text, lang = "uz" } = req.body;
  if (!text) return res.status(400).json({ error: "Text required" });
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=${lang}&client=tw-ob`;
  const options = { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } };
  require("https").get(url, options, (response) => {
    if (response.statusCode !== 200) return res.status(response.statusCode).json({ error: `TTS error ${response.statusCode}` });
    res.setHeader("Content-Type", "audio/mpeg");
    response.pipe(res);
  }).on("error", err => {
    console.error("TTS error:", err);
    res.status(500).json({ error: "TTS failed" });
  });
});

// -------------------- Serve Pages --------------------
app.get("/", (req, res) => res.render("input", { title: "Mahsulotlar", active: "home" }));
app.get("/grafik", (req, res) => res.render("grafik", { title: "Statistika", active: "graph" }));
app.get("/kesimXona", (req, res) => res.render("kesimXona", { title: "Kirim", active: "income" }));
app.get("/chiqim", (req, res) => res.render("chiqim", { title: "Chiqim", active: "expense" }));
app.get("/mikrafon", (req, res) => res.render("mikrafon", { title: "Mikrafon", active: "mic" }));
app.get("/mashinkalar", (req, res) => res.render("mashinkalar", { title: "Mashinkalar", active: "machines" }));
app.get("/kadrlar", (req, res) => res.render("kadrlar", { title: "Kadrlar", active: "staff" }));
app.get("/davomat", (req, res) => res.render("davomat", { title: "Davomat", active: "attendance" }));
app.get("/aksessuar", (req, res) => res.render("aksessuar", { title: "Aksessuarlar", active: "accessories" }));

// -------------------- Start Server (wait for DB) --------------------
const PORT = process.env.PORT || 3900;

async function startServer() {
  const MONGO_URL = process.env.MONGO_URL;
  if (!MONGO_URL) {
    console.error("❌ MONGO_URL is not defined in environment variables.");
    console.error("Please create a .env file with: MONGO_URL=mongodb+srv://...");
    process.exit(1);
  }

  // Mask password in log
  const maskedUrl = MONGO_URL.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@');
  console.log(`Attempting to connect to MongoDB: ${maskedUrl}`);

  try {
    await mongoose.connect(MONGO_URL, {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
    });
    console.log("✅ MongoDB connected successfully");

    await cleanupIndexes();

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`🚀 Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    console.error("Please check your network, credentials, and IP whitelist in MongoDB Atlas.");
    process.exit(1);
  }
}

startServer();