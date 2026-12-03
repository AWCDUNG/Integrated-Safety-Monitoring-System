// Xóa tài khoản tài xế mẫu driver<số>@container.local
// Mặc định chỉ XEM TRƯỚC (dry-run). Xóa thật: node src/scripts/cleanDemoDrivers.js --yes
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/user');
const Container = require('../models/container');
const Conversation = require('../models/conversation');
const Message = require('../models/message');

const DEMO_EMAIL = /^driver\d+@container\.local$/;
const APPLY = process.argv.includes('--yes');

const main = async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI chưa được thiết lập!');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`[Clean] Đã kết nối MongoDB — chế độ: ${APPLY ? 'XÓA THẬT' : 'DRY-RUN (thêm --yes để xóa)'}`);

  const demoDrivers = await User.find({ email: DEMO_EMAIL }).select('name email').lean();
  console.log(`[Clean] Tìm thấy ${demoDrivers.length} tài xế mẫu:`);
  demoDrivers.forEach(d => console.log(` - ${d.name} (${d.email})`));

  if (!demoDrivers.length) return;

  const ids = demoDrivers.map(d => d._id);
  const convIds = await Conversation.find({ participants: { $in: ids } }).distinct('_id');
  console.log(`[Clean] Liên quan: ${convIds.length} cuộc trò chuyện`);

  if (!APPLY) return console.log('[Clean] Dry-run: chưa xóa gì.');

  const unassign = await Container.updateMany({ assignedDriver: { $in: ids } }, { $set: { assignedDriver: null } });
  const msgs = await Message.deleteMany({ conversation: { $in: convIds } });
  const convs = await Conversation.deleteMany({ _id: { $in: convIds } });
  const users = await User.deleteMany({ _id: { $in: ids } });

  console.log(`[Clean] ✅ Gỡ gán ${unassign.modifiedCount} xe, xóa ${msgs.deletedCount} tin nhắn, ` +
    `${convs.deletedCount} cuộc trò chuyện, ${users.deletedCount} tài khoản`);

  const remaining = await User.find().populate('role', 'name').select('name email role').lean();
  console.log('\n[Clean] Tài khoản còn lại:');
  remaining.forEach(u => console.log(` - ${u.name} (${u.email}) [Role: ${u.role?.name}]`));
};

main()
  .catch((err) => { console.error('[Clean] ❌ Lỗi:', err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());