/*************************************************************
 * GOOGLE APPS SCRIPT (Code.gs) – KẾT NỐI ỨNG DỤNG KIỂM KÊ GPMB
 * với Google Sheet + Google Drive            (phiên bản 1.3)
 *
 * Cách dùng:
 * 1. Tạo Google Sheet mới → Extensions → Apps Script → dán toàn bộ mã.
 * 2. (Tùy chọn) đặt TOKEN bên dưới; để '' = không kiểm tra mã.
 *    Nếu đặt TOKEN, nhập đúng mã đó vào Cài đặt của ứng dụng kiểm kê.
 * 3. Chạy thử hàm setup_() một lần để cấp quyền Sheet + Drive.
 * 4. Deploy → New deployment → Web app:
 *      Execute as: Me   |   Who has access: Anyone
 *    Mỗi lần sửa mã: Deploy → Manage deployments → Edit → New version.
 * 5. Dán URL kết thúc /exec vào ứng dụng kiểm kê → Cài đặt.
 *************************************************************/
const TOKEN = '';                       // ví dụ 'QT-2026-xyz' ; '' = tắt kiểm tra
const KK_FOLDER = 'GPMB_Anh_KiemKe';

const HH_COLS = ['code','name','cccd','phone','phone2','address','village','map','plot','project','device','surveyor','updated'];
const AS_COLS = ['id','code','household','type','landKind','name','qty','unit','desc','quality','price','photo','lat','lng','acc','date','surveyor','device','updated'];
const SV_COLS = ['household','owner','witness','date','surveyor','ownerSig','witnessSig','device','updated'];
// Cột lưu dạng văn bản để không mất số 0 đầu (CCCD, điện thoại, mã…)
const TEXT_COLS = ['id','code','household','cccd','phone','phone2','map','plot','date','device'];

function setup_() { getFolder_(KK_FOLDER); SpreadsheetApp.getActiveSpreadsheet(); }

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function authOk_(t) { return !TOKEN || t === TOKEN; }

// GET: ping (kiểm tra URL + token), pullKiemKe (đọc dữ liệu, cần token nếu có)
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'ping') return out_({ ok: true, auth: authOk_(p.token), time: new Date().toISOString() });
  if (p.action === 'pullKiemKe') {
    if (!authOk_(p.token)) return out_({ ok: false, error: 'Sai mã truy cập' });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    return out_({ ok: true, households: readSheet_(ss, 'KK_households'), assets: readSheet_(ss, 'KK_assets'), surveys: readSheet_(ss, 'KK_surveys') });
  }
  return out_({ ok: false, error: 'Hành động không hợp lệ' });
}

// POST: nhận dữ liệu từ điện thoại
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const req = JSON.parse(e.postData.contents);
    if (!authOk_(req.token)) return out_({ ok: false, error: 'Sai mã truy cập (token)' });
    if (req.action === 'appendKiemKe') return out_(appendKiemKe_(req));
    return out_({ ok: false, error: 'Hành động không hợp lệ' });
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function appendKiemKe_(req) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hh = (req.households || []).map(h => pick_(h, HH_COLS));
  const svRaw = req.surveys || [];
  const asRaw = req.assets || [];
  let folder = null;
  const needDrive = asRaw.some(a => a.photoData) || svRaw.some(s => s.ownerSig || s.witnessSig);
  if (needDrive) folder = getFolder_(KK_FOLDER);

  const as = asRaw.map(a => {
    const o = pick_(a, AS_COLS);
    if (a.photoData) {
      const url = saveImg_(folder, a.photoData, (a.code || a.id) + '.jpg');
      if (url) o.photo = url;
    }
    return o;
  });
  const sv = svRaw.map(s => {
    const o = pick_(s, SV_COLS);
    o.ownerSig = s.ownerSig ? saveImg_(folder, s.ownerSig, 'BB_' + s.household + '_nguoi_co_dat.png') : '';
    o.witnessSig = s.witnessSig ? saveImg_(folder, s.witnessSig, 'BB_' + s.household + '_nguoi_lam_chung.png') : '';
    return o;
  });

  upsert_(ss, 'KK_households', HH_COLS, hh, 'code');
  upsert_(ss, 'KK_assets', AS_COLS, as, 'id');
  upsert_(ss, 'KK_surveys', SV_COLS, sv, 'household');
  return { ok: true, households: hh.length, assets: as.length, surveys: sv.length };
}

function pick_(src, cols) { const o = {}; cols.forEach(c => o[c] = src[c] == null ? '' : src[c]); return o; }

function saveImg_(folder, data, name) {
  const m = String(data).match(/^data:(image\/\w+);base64,(.+)$/);
  if (!m) return '';
  return folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name)).getUrl();
}

function getFolder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function cell_(c, v) {
  if (v == null) return '';
  return TEXT_COLS.indexOf(c) >= 0 ? String(v) : v;
}
function fmt_(sh, cols, row, n) {
  cols.forEach((c, i) => { if (TEXT_COLS.indexOf(c) >= 0) sh.getRange(row, i + 1, n, 1).setNumberFormat('@'); });
}

function readSheet_(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const tz = ss.getSpreadsheetTimeZone();
  const v = sh.getDataRange().getValues();
  const head = v[0], out = [];
  for (let i = 1; i < v.length; i++) {
    const o = {}; let any = false;
    for (let j = 0; j < head.length; j++) {
      let x = v[i][j];
      if (x instanceof Date) x = Utilities.formatDate(x, tz, 'yyyy-MM-dd');
      if (x !== '' && x != null) any = true;
      o[head[j]] = x;
    }
    if (any) out.push(o);
  }
  return out;
}

// Ghi thêm hoặc cập nhật dòng theo khóa
function upsert_(ss, name, cols, rows, key) {
  if (!rows.length) return;
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const k = cols.indexOf(key), last = sh.getLastRow(), exist = {};
  if (last > 1) sh.getRange(2, k + 1, last - 1, 1).getValues().forEach((r, i) => exist[String(r[0])] = i + 2);
  const add = [];
  rows.forEach(r => {
    const vals = cols.map(c => cell_(c, r[c]));
    const at = exist[String(r[key])];
    if (at) { fmt_(sh, cols, at, 1); sh.getRange(at, 1, 1, cols.length).setValues([vals]); }
    else add.push(vals);
  });
  if (add.length) {
    const s = sh.getLastRow() + 1;
    fmt_(sh, cols, s, add.length);
    sh.getRange(s, 1, add.length, cols.length).setValues(add);
  }
}
