// File: src/controllers/tripCtrl.js
// Điều phối lịch trình chuyến xe — check trùng lịch, trạng thái xe & phân quyền Driver
const crypto = require('crypto');
const mongoose = require('mongoose');
const Trip = require('../models/trip');
const { VALID_HAZARD_CLASSES, VALID_TRIP_STATUSES } = require('../models/trip');
const Container = require('../models/container');
const User = require('../models/user');
const { isObjectId, isString, toInt, toDate } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('tripCtrl');

const toNumOrNull = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function cleanWaypoint(raw, label) {
  const addr = typeof raw?.address === 'string' ? raw.address.trim() : '';
  if (!isString(addr, { min: 1, max: 200 })) {
    return { error: `Địa chỉ ${label} không hợp lệ (1–200 ký tự)!` };
  }
  const lat = toNumOrNull(raw?.lat);
  const lng = toNumOrNull(raw?.lng);
  if ((lat !== null && (lat < -90 || lat > 90)) || (lng !== null && (lng < -180 || lng > 180))) {
    return { error: `Tọa độ ${label} không hợp lệ!` };
  }
  return { value: { address: addr, lat, lng } };
}

// Ước lượng khoảng cách & ETA fallback theo Haversine nếu chưa truyền distanceKm/estimatedMinutes
function estimateRouteMetrics(origin, destination, providedKm, providedMins) {
  let distanceKm = toNumOrNull(providedKm);
  let estimatedMinutes = toNumOrNull(providedMins);

  if (
    distanceKm === null &&
    origin?.lat !== null && origin?.lng !== null &&
    destination?.lat !== null && destination?.lng !== null
  ) {
    const R = 6371;
    const dLat = ((destination.lat - origin.lat) * Math.PI) / 180;
    const dLng = ((destination.lng - origin.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((origin.lat * Math.PI) / 180) *
        Math.cos((destination.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    const airKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    distanceKm = Math.round(airKm * 1.25 * 10) / 10;
  }

  if (estimatedMinutes === null && distanceKm !== null && distanceKm > 0) {
    estimatedMinutes = Math.max(15, Math.round((distanceKm / 48) * 60));
  }

  return { distanceKm, estimatedMinutes };
}

function generateTripCode() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TR-${ymd}-${rnd}`;
}

// Kiểm tra trùng khung giờ chuyến trên cùng container hoặc driver
async function findScheduleConflict({ containerId, driverId, start, end, excludeId = null }) {
  const winStart = new Date(start.getTime() - 30 * 60000);
  const winEnd = new Date((end || new Date(start.getTime() + 4 * 3600000)).getTime() + 30 * 60000);

  const orOwners = [{ container: containerId }];
  if (driverId) orOwners.push({ driver: driverId });

  const filter = {
    status: { $in: ['planned', 'in_progress'] },
    $or: orOwners,
    departureTime: { $lt: winEnd },
  };
  if (excludeId) filter._id = { $ne: excludeId };

  const candidates = await Trip.find(filter)
    .select('tripCode container driver containerCode departureTime eta estimatedMinutes status')
    .lean();

  for (const t of candidates) {
    const tStart = new Date(t.departureTime);
    const tEnd = t.eta
      ? new Date(t.eta)
      : new Date(tStart.getTime() + ((t.estimatedMinutes || 240) * 60000));
    if (tEnd > winStart && tStart < winEnd) {
      return t;
    }
  }
  return null;
}

async function getDriverContainer(userId) {
  return Container.findOne({ assignedDriver: userId }).select('_id deviceId').lean();
}

// 1. Danh sách chuyến vận chuyển (Driver chỉ xem chuyến của mình hoặc xe của mình)
exports.getSchedules = async (req, res) => {
  try {
    const role = req.user?.roleName;
    const { status, containerId, hazardClass, search } = req.query;
    const page = toInt(req.query.page, 1, 1, 1000);
    const limit = toInt(req.query.limit, 50, 1, 200);

    const filter = {};
    let driverContainer = null;
    if (role === 'Driver') {
      driverContainer = await getDriverContainer(req.user.id);
      filter.$or = [{ driver: req.user.id }];
      if (driverContainer?._id) filter.$or.push({ container: driverContainer._id });
    } else if (containerId && containerId !== 'all') {
      if (!isObjectId(containerId)) return fail(res, 400, 'containerId không hợp lệ!');
      filter.container = containerId;
    }

    if (status && VALID_TRIP_STATUSES.includes(status)) filter.status = status;
    if (hazardClass && VALID_HAZARD_CLASSES.includes(hazardClass)) filter.hazardClass = hazardClass;

    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const searchCond = {
        $or: [
          { tripCode: rx },
          { cargoName: rx },
          { containerCode: rx },
          { 'origin.address': rx },
          { 'destination.address': rx },
        ],
      };
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, searchCond];
        delete filter.$or;
      } else {
        Object.assign(filter, searchCond);
      }
    }

    let scopeMatch = {};
    if (role === 'Driver') {
      const uid = isObjectId(String(req.user.id)) ? new mongoose.Types.ObjectId(String(req.user.id)) : req.user.id;
      const orList = [{ driver: uid }];
      if (driverContainer?._id) orList.push({ container: driverContainer._id });
      scopeMatch = { $or: orList };
    }

    const [items, total, agg] = await Promise.all([
      Trip.find(filter)
        .sort({ departureTime: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('container', 'code name deviceId licensePlate status')
        .populate('driver', 'name email driverProfile.phone')
        .populate('createdBy', 'name')
        .lean(),
      Trip.countDocuments(filter),
      Trip.aggregate([
        { $match: scopeMatch },
        {
          $group: {
            _id: null,
            planned: { $sum: { $cond: [{ $eq: ['$status', 'planned'] }, 1, 0] } },
            inProgress: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const summary = agg[0] || { planned: 0, inProgress: 0, completed: 0, cancelled: 0 };
    delete summary._id;

    res.json({
      status: 'success',
      data: items,
      summary,
      pagination: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    serverError(res, 'getSchedules', error);
  }
};

// 2. Lấy các chuyến đang chạy (gắn badge lên Dashboard CommandCenter)
exports.getActiveTrips = async (req, res) => {
  try {
    const filter = { status: 'in_progress' };
    if (req.user?.roleName === 'Driver') {
      const myContainer = await getDriverContainer(req.user.id);
      filter.$or = [{ driver: req.user.id }];
      if (myContainer?._id) filter.$or.push({ container: myContainer._id });
    }
    const trips = await Trip.find(filter)
      .select('tripCode container deviceId containerCode cargoName hazardClass origin destination eta status')
      .populate('driver', 'name')
      .lean();
    res.json({ status: 'success', data: trips });
  } catch (error) {
    serverError(res, 'getActiveTrips', error);
  }
};

// 3. Tạo chuyến mới (Admin / Manager)
exports.createSchedule = async (req, res) => {
  try {
    const body = req.body || {};
    const containerId = body.containerId || body.container;
    if (!isObjectId(containerId)) return fail(res, 400, 'Vui lòng chọn container hợp lệ!');

    const container = await Container.findById(containerId)
      .select('_id code deviceId status assignedDriver')
      .lean();
    if (!container) return fail(res, 404, 'Container không tồn tại!');

    const cargoName = typeof body.cargoName === 'string' ? body.cargoName.trim() : '';
    if (!isString(cargoName, { min: 1, max: 140 })) {
      return fail(res, 400, 'Tên hàng hóa không hợp lệ (1–140 ký tự)!');
    }

    const hazardClass = body.hazardClass || 'flammable_gas';
    if (!VALID_HAZARD_CLASSES.includes(hazardClass)) return fail(res, 400, 'Nhóm hàng nguy hiểm không hợp lệ!');

    const status = body.status || 'planned';
    if (!['planned', 'in_progress'].includes(status)) {
      return fail(res, 400, 'Trạng thái tạo mới chỉ nhận planned hoặc in_progress!');
    }
    if (status === 'in_progress' && container.status !== 'active') {
      return fail(res, 400, `Container "${container.code}" đang ở trạng thái ${container.status}, không thể xuất phát ngay!`);
    }

    const originClean = cleanWaypoint(body.origin, 'xuất phát');
    if (originClean.error) return fail(res, 400, originClean.error);
    const destClean = cleanWaypoint(body.destination, 'điểm đến');
    if (destClean.error) return fail(res, 400, destClean.error);

    const departureTime = body.departureTime ? toDate(body.departureTime) : new Date();
    if (!departureTime) return fail(res, 400, 'Thời gian khởi hành không hợp lệ!');

    let driverId = body.driverId || container.assignedDriver || null;
    if (driverId) {
      if (!isObjectId(String(driverId))) return fail(res, 400, 'driverId không hợp lệ!');
      const driverDoc = await User.findById(driverId).populate('role', 'name').lean();
      if (!driverDoc || !driverDoc.isActive || driverDoc.role?.name !== 'Driver') {
        return fail(res, 400, 'Tài xế được chọn không hợp lệ hoặc đã bị khóa!');
      }
      driverId = driverDoc._id;
    }

    const { distanceKm, estimatedMinutes } = estimateRouteMetrics(
      originClean.value,
      destClean.value,
      body.distanceKm,
      body.estimatedMinutes
    );

    let eta = body.eta ? toDate(body.eta) : null;
    if (body.eta && !eta) return fail(res, 400, 'Thời gian dự kiến đến (ETA) không hợp lệ!');
    if (!eta && estimatedMinutes) {
      eta = new Date(departureTime.getTime() + estimatedMinutes * 60000);
    }
    if (eta && eta < departureTime) {
      return fail(res, 400, 'Thời gian dự kiến đến (ETA) không được nhỏ hơn thời gian khởi hành!');
    }

    if (status === 'in_progress') {
      const running = await Trip.findOne({
        status: 'in_progress',
        $or: driverId ? [{ container: container._id }, { driver: driverId }] : [{ container: container._id }],
      }).select('tripCode').lean();
      if (running) {
        return fail(res, 409, `Xe hoặc tài xế đang chạy chuyến "${running.tripCode}", hãy hoàn thành trước!`);
      }
    }

    const overlap = await findScheduleConflict({
      containerId: container._id,
      driverId,
      start: departureTime,
      end: eta,
    });
    if (overlap) {
      return fail(res, 409, `Trùng khung giờ với chuyến "${overlap.tripCode}" (${overlap.containerCode})!`);
    }

    const rawCode = typeof body.tripCode === 'string' ? body.tripCode.trim().toUpperCase() : '';
    const tripCode = rawCode || generateTripCode();
    if (!/^[A-Z0-9_-]{3,32}$/.test(tripCode)) {
      return fail(res, 400, 'Mã chuyến chỉ gồm chữ in hoa, số, _, - (3–32 ký tự)!');
    }

    const cargoWeightKg = toNumOrNull(body.cargoWeightKg);
    if (cargoWeightKg !== null && cargoWeightKg < 0) return fail(res, 400, 'Khối lượng hàng không hợp lệ!');

    let created;
    try {
      created = await Trip.create({
        tripCode,
        container: container._id,
        deviceId: container.deviceId || '',
        containerCode: container.code || '',
        driver: driverId,
        cargoName,
        hazardClass,
        cargoWeightKg,
        origin: originClean.value,
        destination: destClean.value,
        distanceKm,
        estimatedMinutes,
        departureTime,
        eta,
        actualStartTime: status === 'in_progress' ? new Date() : null,
        status,
        notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '',
        createdBy: req.user.id,
      });
    } catch (err) {
      if (err.code === 11000) return fail(res, 409, `Mã chuyến "${tripCode}" đã tồn tại!`);
      throw err;
    }

    const populated = await Trip.findById(created._id)
      .populate('container', 'code name deviceId licensePlate status')
      .populate('driver', 'name email driverProfile.phone')
      .lean();

    const io = req.app.get('io');
    if (io && status === 'in_progress') {
      io.to('devices:all').to(`device:${populated.deviceId}`).emit('schedule:updated', populated);
    }

    res.status(201).json({
      status: 'success',
      message: `Đã tạo lịch trình "${populated.tripCode}"`,
      data: populated,
    });
  } catch (error) {
    serverError(res, 'createSchedule', error);
  }
};

// 4. Cập nhật thông tin chuyến (Admin / Manager)
exports.updateSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID chuyến không hợp lệ!');

    const doc = await Trip.findById(id);
    if (!doc) return fail(res, 404, 'Chuyến không tồn tại!');

    const body = req.body || {};
    if (body.cargoName !== undefined) {
      const n = typeof body.cargoName === 'string' ? body.cargoName.trim() : '';
      if (!isString(n, { min: 1, max: 140 })) return fail(res, 400, 'Tên hàng hóa không hợp lệ!');
      doc.cargoName = n;
    }
    if (body.hazardClass !== undefined) {
      if (!VALID_HAZARD_CLASSES.includes(body.hazardClass)) return fail(res, 400, 'Nhóm hàng nguy hiểm không hợp lệ!');
      doc.hazardClass = body.hazardClass;
    }
    if (body.cargoWeightKg !== undefined) {
      const w = toNumOrNull(body.cargoWeightKg);
      if (w !== null && w < 0) return fail(res, 400, 'Khối lượng hàng không hợp lệ!');
      doc.cargoWeightKg = w;
    }
    if (body.origin !== undefined) {
      const c = cleanWaypoint(body.origin, 'xuất phát');
      if (c.error) return fail(res, 400, c.error);
      doc.origin = c.value;
    }
    if (body.destination !== undefined) {
      const c = cleanWaypoint(body.destination, 'điểm đến');
      if (c.error) return fail(res, 400, c.error);
      doc.destination = c.value;
    }
    if (body.departureTime !== undefined) {
      const d = toDate(body.departureTime);
      if (!d) return fail(res, 400, 'Thời gian khởi hành không hợp lệ!');
      doc.departureTime = d;
    }
    if (body.eta !== undefined) {
      doc.eta = body.eta ? toDate(body.eta) : null;
      if (body.eta && !doc.eta) return fail(res, 400, 'ETA không hợp lệ!');
    }
    if (doc.eta && doc.eta < doc.departureTime) {
      return fail(res, 400, 'Thời gian dự kiến đến (ETA) không được nhỏ hơn thời gian khởi hành!');
    }
    if (body.distanceKm !== undefined) {
      const dist = toNumOrNull(body.distanceKm);
      if (dist !== null && dist < 0) return fail(res, 400, 'Quãng đường (km) phải >= 0!');
      doc.distanceKm = dist;
    }
    if (body.estimatedMinutes !== undefined) {
      const mins = toNumOrNull(body.estimatedMinutes);
      if (mins !== null && mins < 0) return fail(res, 400, 'Thời gian dự kiến (phút) phải >= 0!');
      doc.estimatedMinutes = mins;
    }
    if (body.notes !== undefined) {
      doc.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
    }
    if (body.driverId !== undefined) {
      if (!body.driverId) {
        doc.driver = null;
      } else {
        if (!isObjectId(String(body.driverId))) return fail(res, 400, 'driverId không hợp lệ!');
        const driverDoc = await User.findById(body.driverId).populate('role', 'name').lean();
        if (!driverDoc || !driverDoc.isActive || driverDoc.role?.name !== 'Driver') {
          return fail(res, 400, 'Tài xế không hợp lệ!');
        }
        doc.driver = driverDoc._id;
      }
    }

    if (doc.status === 'planned' || doc.status === 'in_progress') {
      if (doc.status === 'in_progress' && body.driverId !== undefined && doc.driver) {
        const running = await Trip.findOne({
          _id: { $ne: doc._id },
          status: 'in_progress',
          driver: doc.driver,
        }).select('tripCode').lean();
        if (running) {
          return fail(res, 409, `Tài xế đang chạy chuyến "${running.tripCode}", không thể gán thêm!`);
        }
      }
      const overlap = await findScheduleConflict({
        containerId: doc.container,
        driverId: doc.driver,
        start: doc.departureTime,
        end: doc.eta,
        excludeId: doc._id,
      });
      if (overlap) {
        return fail(res, 409, `Trùng khung giờ với chuyến "${overlap.tripCode}" (${overlap.containerCode})!`);
      }
    }

    await doc.save();

    const updated = await Trip.findById(doc._id)
      .populate('container', 'code name deviceId licensePlate status')
      .populate('driver', 'name email driverProfile.phone')
      .lean();

    const io = req.app?.get?.('io');
    if (io) {
      io.to('devices:all').to(`device:${updated.deviceId}`).emit('schedule:updated', updated);
    }

    res.json({ status: 'success', message: `Đã cập nhật chuyến "${updated.tripCode}"`, data: updated });
  } catch (error) {
    serverError(res, 'updateSchedule', error);
  }
};

// 5. Chuyển trạng thái chuyến (planned → in_progress → completed / cancelled)
exports.updateScheduleStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID chuyến không hợp lệ!');

    const { status: nextStatus, notes } = req.body || {};
    if (!VALID_TRIP_STATUSES.includes(nextStatus)) return fail(res, 400, 'Trạng thái chuyến không hợp lệ!');

    const doc = await Trip.findById(id);
    if (!doc) return fail(res, 404, 'Chuyến không tồn tại!');

    if (['completed', 'cancelled'].includes(doc.status) && nextStatus !== doc.status) {
      return fail(res, 400, `Chuyến "${doc.tripCode}" đã ${doc.status === 'completed' ? 'hoàn thành' : 'hủy'}, không thể chuyển sang trạng thái khác!`);
    }

    if (req.user?.roleName === 'Driver') {
      const myContainer = await getDriverContainer(req.user.id);
      const isMine =
        (doc.driver && String(doc.driver) === String(req.user.id)) ||
        (myContainer && String(doc.container) === String(myContainer._id));
      if (!isMine) return fail(res, 403, 'Bạn không có quyền thao tác chuyến của tài xế khác!');
    }

    if (nextStatus === 'in_progress') {
      const container = await Container.findById(doc.container).select('code status').lean();
      if (!container || container.status !== 'active') {
        return fail(
          res,
          400,
          `Container "${container?.code || doc.containerCode}" hiện ở trạng thái ${container?.status || 'unknown'}, không thể bắt đầu chạy!`
        );
      }
      const running = await Trip.findOne({
        _id: { $ne: doc._id },
        status: 'in_progress',
        $or: doc.driver ? [{ container: doc.container }, { driver: doc.driver }] : [{ container: doc.container }],
      }).select('tripCode').lean();
      if (running) {
        return fail(res, 409, `Xe hoặc tài xế đang chạy chuyến "${running.tripCode}"!`);
      }
      if (!doc.actualStartTime) doc.actualStartTime = new Date();
    } else if (nextStatus === 'completed') {
      if (!doc.actualStartTime) doc.actualStartTime = doc.departureTime || new Date();
      doc.actualArrival = new Date();
    }

    doc.status = nextStatus;
    if (typeof notes === 'string') doc.notes = notes.trim().slice(0, 500);
    await doc.save();

    const updated = await Trip.findById(doc._id)
      .populate('container', 'code name deviceId licensePlate status')
      .populate('driver', 'name email driverProfile.phone')
      .lean();

    const io = req.app.get('io');
    if (io) {
      io.to('devices:all').to(`device:${updated.deviceId}`).emit('schedule:updated', updated);
    }

    res.json({
      status: 'success',
      message: `Đã cập nhật trạng thái chuyến "${updated.tripCode}" → ${nextStatus}`,
      data: updated,
    });
  } catch (error) {
    serverError(res, 'updateScheduleStatus', error);
  }
};

// 6. Admin xóa chuyến
exports.deleteSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return fail(res, 400, 'ID chuyến không hợp lệ!');

    const deleted = await Trip.findByIdAndDelete(id).lean();
    if (!deleted) return fail(res, 404, 'Chuyến không tồn tại!');

    res.json({ status: 'success', message: `Đã xóa chuyến "${deleted.tripCode}"` });
  } catch (error) {
    serverError(res, 'deleteSchedule', error);
  }
};
