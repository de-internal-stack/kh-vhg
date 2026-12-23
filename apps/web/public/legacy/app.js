// ═══════════════ DATA MODEL ═══════════════
const TYPES = {
  WW:  {code:'11A',name:'Weekly Woodworking'},
  PLY: {code:'11B',name:'Plywood Incoming'},
  DIR: {code:'11C',name:'Daily Inline Report'},
  PIG: {code:'11D',name:'Pre-production Inline'},
  FIN: {code:'11E',name:'Final Inspection'},
  LCR: {code:'11F',name:'Load Container Report'},
  UVC: {code:'11G',name:'UV Color Check'},
  PHL: {code:'11H',name:'Báo cáo ảnh công đoạn'}
};

const TEMPLATES = {
  plywood:[
    ["core7","Kết cấu lõi 7 lớp","Không tách lớp, rỗng lõi, chồng lõi hoặc khe hở; không dùng eucalyptus","visual"],
    ["veneer-front","Veneer mặt trước D+","Không lộ cốt, không bong/tách lớp, không phồng giộp, màu đồng đều","visual"],
    ["veneer-back","Veneer mặt sau D/E","Đúng cấp mặt theo từng PO/mẫu PPS","visual"],
    ["length","Chiều dài tấm","2440 mm; dung sai theo bản vẽ/PPS","number"],
    ["width","Chiều rộng tấm","1220 mm; dung sai theo bản vẽ/PPS","number"],
    ["thick","Độ dày ván","12 mm; đo nhiều điểm, dung sai theo PO/PPS","number"],
    ["squareness","Độ vuông góc","Theo bản vẽ/PPS","visual"],
    ["warp-length","Độ cong vênh chiều dài","≤ 7 mm theo TC-VHGLF","number"],
    ["warp-width","Độ cong vênh chiều rộng","≤ 3.5 mm theo TC-VHGLF","number"],
    ["warp-twist","Cong xoắn (twist warp)","Không chấp nhận; mức nghiêm trọng Cr","visual"],
    ["moisture","Độ ẩm","≤ 12%; BM-VHGLF-02 ghi 8–10%","number"],
    ["density","Khối lượng riêng","Ghi số đo thực tế kg/m³","number"],
    ["gloss","Độ bóng UV","35 ± 5 (30–40) theo TC-VHGLF","number"],
    ["uv-adhesion","Bám dính lớp UV","Tối thiểu 4B theo ASTM D3359","visual"],
    ["uv-dry","Bề mặt UV khô, không dính tay","Không chấp nhận ướt/dính tay","visual"],
    ["uv-coat","Lớp UV đồng đều/đúng số mặt","Theo PO: 1 mặt hoặc 2 mặt UV","visual"],
    ["surface","Bề mặt – vết keo/bột bả/xước","Không vết keo, trám trét lem, trầy xước vượt chuẩn","visual"],
    ["color","Màu sắc mặt veneer","Không loang màu/lệch màu rõ","visual"],
    ["pps","Đối chiếu PPS","So sánh mẫu đã ký 800–1000 mm","visual"],
    ["pallet","Chiều cao kiện/pallet","≤ 915 mm","number"]
  ],
  whitewood:[
    ["front","Ngoại quan mặt trước","Ảnh chụp tổng quan mặt trước","visual"],
    ["back","Ngoại quan mặt sau","Ảnh chụp tổng quan mặt sau","visual"],
    ["dimension","Quy cách sản phẩm","Chiều dài, rộng, dày theo bản vẽ","visual"],
    ["length","Chiều dài","Theo bản vẽ chi tiết","number"],
    ["width","Chiều rộng","Theo bản vẽ chi tiết","number"],
    ["thick","Độ dày","Theo bản vẽ chi tiết","number"],
    ["profile","Hình dáng/profile","Theo bản vẽ và PPS","visual"],
    ["hole","Quy cách lỗ khoan","Kích thước, đường kính theo bản vẽ","visual"],
    ["hinge-dia","Đường kính lỗ bản lề","Theo bản vẽ","number"],
    ["hinge-depth","Độ sâu lỗ bản lề","Theo bản vẽ","number"],
    ["hole-position","Vị trí lỗ khoan/bản lề","Theo bản vẽ","visual"],
    ["groove","Ngàm rãnh/mộng","Đúng quy cách","visual"],
    ["groove-pos","Vị trí ngàm-rãnh-mộng","Theo bản vẽ","visual"],
    ["structure","Kết cấu chắc chắn","Không nứt, lỏng, tách mối ghép","visual"],
    ["scratch","Trầy xước","Không vượt tiêu chuẩn chất lượng","visual"],
    ["edge","Bo cạnh R3/lẹm cạnh","Theo bản vẽ; bo cạnh R3","visual"],
    ["joint","Giáp mí/hở/cao thấp","Không hở/cao thấp vượt bản vẽ","visual"],
    ["rail","Chiều rộng đố","Theo bản vẽ","number"],
    ["panel-gap","Độ cao panel–đố","5.9 mm; áp dụng khi đúng SKU/bản vẽ","number"],
    ["bumper-hole","Độ sâu lỗ khoan bumper","11 mm; áp dụng khi đúng SKU/bản vẽ","number"]
  ],
  door:[
    ["ww-moisture","White wood – độ ẩm","7–10%","number"],
    ["ww-size","White wood – kích thước","Theo bản vẽ","visual"],
    ["ww-profile","White wood – profile","Theo bản vẽ","visual"],
    ["ww-construction","White wood – kết cấu","Kết cấu chắc chắn","visual"],
    ["ww-appearance","White wood – ngoại quan","Theo tiêu chuẩn chất lượng","visual"],
    ["paint-process","Quy trình sơn NCC","Quy trình được ký, đóng dấu nhà cung cấp sơn","visual"],
    ["uv-panel-adhesion","UV – bám dính center panel","4B–5B, kiểm tra cuối chuyền UV","visual"],
    ["uv-rail-adhesion","UV – bám dính rail","4B–5B, kiểm tra cuối chuyền UV","visual"],
    ["uv-dft","UV – độ dày màng khô","2.2–3.0 mils, cuối chuyền UV","number"],
    ["uv-xrite","UV – X-Rite D65/10","Ghi L*, a*, b* và đối chiếu mẫu master","visual"],
    ["primer-adhesion","Primer – bám dính","4B–5B sau 24h","visual"],
    ["primer-dft","Primer – độ dày màng khô","3.5–4.5 mils; đo sau 1.5h/24h","number"],
    ["primer-xrite","Primer – X-Rite D65/10","Ghi L*, a*, b*, so master","visual"],
    ["topcoat-adhesion","Topcoat – bám dính","4B–5B sau 24h","visual"],
    ["topcoat-dft","Topcoat – độ dày màng khô","4.5–7.0 mils; đo sau 1.5h/24h","number"],
    ["topcoat-color","Topcoat – X-Rite/ΔE","D65/10, F02/10, A10; ΔE theo mẫu master","visual"],
    ["topcoat-gloss","Topcoat – độ bóng","Theo tiêu chuẩn riêng màu/mẫu master","number"],
    ["final-moisture","Thành phẩm – độ ẩm","7–10%","number"],
    ["final-appearance","Thành phẩm – ngoại quan","Theo TCCL, màu so master","visual"],
    ["final-adhesion","Thành phẩm – bám dính","4B–5B","visual"],
    ["final-dft","Thành phẩm – màng sơn","4.5–7 mils","number"],
    ["final-approval","Ký mẫu/Fabuwood","Chỉ trình ký sau khi các yêu cầu đã đạt","visual"]
  ],
  loading:[
    ["container-no","Mã container/ảnh vỏ container","Ghi mã container và ảnh nhận dạng","visual"],
    ["container-condition","Tình trạng container","Ảnh trước đóng; quan sát vỏ/sàn/độ sạch","visual"],
    ["date","Ngày đóng hàng","Theo loading report","visual"],
    ["pallet-qty","Số lượng pallet","Theo thực tế đóng và PO","number"],
    ["pallet-photo","Ảnh xếp kiện/pallet","Ảnh các bước chất hàng","visual"],
    ["desiccant-unit","Khối lượng 1 gói hút ẩm","1000 g/gói","number"],
    ["desiccant-packs","Số gói hút ẩm","10 gói","number"],
    ["desiccant-total","Tổng khối lượng hút ẩm","10 kg","number"],
    ["container-final","Ảnh đóng cửa/seal","Hình ảnh số seal nếu có","visual"]
  ],
  coloruv:[
    ["pps","Mẫu màu PPS chuẩn","Ảnh mẫu đã phê duyệt","visual"],
    ["veneer-grade","Phân loại veneer sau xử lý","Theo nhóm màu 1–4","visual"],
    ["sanding","Sau chà nhám","Ngoại quan/ảnh so sánh","visual"],
    ["stain","Stain/Pigment","Màu, ảnh, mã pha chế theo quy trình","visual"],
    ["sealer","Sealer/Primer","Ảnh, độ dày và ghi chú","visual"],
    ["uv","Sau cán UV","Bề mặt, độ bám dính, độ bóng","visual"],
    ["xrite-l","X-Rite L*","So sánh PPS/giá trị chuẩn","number"],
    ["xrite-a","X-Rite a*","So sánh PPS/giá trị chuẩn","number"],
    ["xrite-b","X-Rite b*","So sánh PPS/giá trị chuẩn","number"],
    ["gloss","Độ bóng","Theo mẫu master/PO","number"]
  ],
  cabinet:[
    ["components","Đủ bộ chi tiết","Cánh, khung, mặt hộc và phụ kiện theo BOM","visual"],
    ["assemble","Lắp ráp cabinet set","Kết cấu chắc chắn và độ vuông","visual"],
    ["gap","Khe hở cánh/hộc","Theo bản vẽ, khe hở đều","visual"],
    ["hinge","Bản lề/lỗ khoan","Đúng vị trí và hoạt động","visual"],
    ["surface","Bề mặt/màu sơn","Theo PPS, không xước và loang","visual"],
    ["drawer","Mặt hộc/hoạt động ngăn kéo","Đóng mở êm, không cấn","visual"],
    ["pack","Đóng gói bộ","Đủ phụ kiện, tem nhãn, bảo vệ góc","visual"],
    ["pallet","Pallet/bàn giao","Ảnh và số lượng thực tế","visual"]
  ]
};
const TYPE_TEMPLATE = {PLY:'plywood',WW:'whitewood',DIR:'whitewood',PIG:'door',FIN:'cabinet',LCR:'loading',UVC:'coloruv'};

// Master data (users, purchase orders + lines) is loaded from the server by the sync
// engine (window.__vhg) and kept in these arrays in place. No business data is hardcoded.
const USERS = [];
const POS = [];

// Một danh mục điều hướng duy nhất; mỗi mục khai báo vai trò được thấy.
const NAV_ALL = [
  {id:'dashboard',    label:'Tổng quan',        roles:['admin','lead','qc','mer']},
  {id:'pos',          label:'Purchase Orders',  roles:['admin','lead','qc','mer']},
  {id:'review',       label:'Phiếu chờ duyệt',  roles:['admin','lead'], badge:'submitted'},
  {id:'inspections',  label:'Phiếu kiểm tra',   roles:['qc']},
  {id:'po-progress',  label:'Tiến độ PO',       roles:['mer']},
  {id:'container',    label:'Đóng container',   roles:['admin','lead','qc']},
  {id:'ncr',          label:'Vấn đề / NCR',     roles:['admin','lead','qc','mer'], badge:'ncr-open'},
  {id:'capa',         label:'CAPA',             roles:['admin','lead']},
  {id:'staff',        label:'Nhân sự QC',       roles:['admin','lead']},
  {id:'catalog',      label:'Danh mục',         roles:['admin']},
  {id:'settings',     label:'Cài đặt',          roles:['admin']}
];
const NAV = new Proxy({}, {get:(_,role)=>NAV_ALL.filter(n=>n.roles.includes(role))});

// DB
const DB_KEY = 'vhg-qc-web-v1';
let DB = null;
let ME = null;
let CURRENT_PAGE = '';
let CURRENT_INSP = null;

// Local-first store: DB is the in-memory working copy of the current user's IndexedDB
// database. saveDB() persists changed records to IndexedDB and queues them for sync.
function loadDB(){ DB = window.__vhg.getDB(); }
function saveDB(){ ensureDB(); return window.__vhg.commit(); }

const LOGO_ICON = 'data:image/png;base64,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';
const ICONS = {
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
};
const ic=(n,st='')=>`<svg class="i" viewBox="0 0 24 24" style="${st}">${ICONS[n]||''}</svg>`;
const NAV_ICON={dashboard:'dashboard',pos:'box',review:'clipboard',ncr:'alert',capa:'target',container:'truck',staff:'users',reports:'activity',work:'inbox',inspections:'file','po-progress':'box',photos:'image',catalog:'database',settings:'wrench'};
const PAGE_SUB={};
function applyIcons(root){(root||document).querySelectorAll('[data-ic]').forEach(e=>{e.innerHTML=ic(e.dataset.ic);});document.querySelectorAll('img[data-logo]').forEach(e=>e.src=LOGO_ICON);}
function applyTheme(t){document.documentElement.dataset.theme=t;try{localStorage.setItem('vhg-web-theme',t)}catch(e){}const b=document.getElementById('theme-btn');if(b)b.innerHTML=ic(t==='dark'?'sun':'moon');}
function toggleTheme(){applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');}
(function(){let t=null;try{t=localStorage.getItem('vhg-web-theme')}catch(e){}if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;})();
document.addEventListener('DOMContentLoaded',()=>{applyIcons();applyTheme(document.documentElement.dataset.theme);const l=document.createElement('link');l.rel='icon';l.href=LOGO_ICON;document.head.appendChild(l);});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&ME){e.preventDefault();document.getElementById('gsearch').focus();}});
function doSearch(q){
  document.getElementById('spop')?.remove();q=(q||'').trim().toLowerCase();if(!q)return;
  const res=[];
  (typeof POS!=='undefined'?POS:[]).forEach(p=>{if((p.id+' '+(p.product||'')+' '+(p.factory||'')).toLowerCase().includes(q))res.push({t:p.id,s:(p.product||'')+' · '+(p.factory||''),go:()=>{navigate('pos');}});});
  DB.inspections.forEach(i=>{if((i.id+' '+i.poId+' '+i.type).toLowerCase().includes(q))res.push({t:i.id+' · '+(TYPES[i.type]?.name||i.type),s:i.poId+' · '+getUser(i.assignedTo).name,go:()=>showInspDetail(i.id)});});
  DB.ncrs.forEach(n=>{if((n.id+' '+n.poId+' '+(n.desc||'')).toLowerCase().includes(q))res.push({t:n.id,s:n.poId+' · '+(n.desc||'').slice(0,60),go:()=>{navigate('ncr');}});});
  const box=document.createElement('div');box.className='spop';box.id='spop';
  box.innerHTML=res.length?res.slice(0,12).map((r,k)=>`<div class="sp-it" data-k="${k}">${esc(r.t)}<small>${esc(r.s)}</small></div>`).join(''):'<div class="sp-it">Không tìm thấy</div>';
  box.querySelectorAll('[data-k]').forEach(el=>el.onmousedown=()=>{res[+el.dataset.k].go();document.getElementById('gsearch').value='';});
  document.querySelector('.search').appendChild(box);
}

// ═══════════════ AUTH ═══════════════
let selectedRole = null;
// Called by the bridge after a successful login / session restore.
function doLogin(){
  ME = window.__vhg.currentUser();
  if(!ME) return;
  loadDB(); ensureDB();
  document.getElementById('login-screen').style.display='none';
  document.getElementById('app').style.display='block';
  renderApp();
  applyTheme(document.documentElement.dataset.theme);
}

// UI teardown only. Use vhgLogout() (bridge) to actually sign out.
function doLogout(){
  ME = null; selectedRole = null; CURRENT_INSP = null; document.getElementById('gsearch').value='';
  closeModal(); closePanel();
  document.getElementById('app').style.display='none';
  document.getElementById('login-screen').style.display='grid';
}

// ═══════════════ APP SHELL ═══════════════
function renderApp(){
  renderSidebar();
  navigate('dashboard');
}

function renderSidebar(){
  const nav = NAV[ME.role]||[];
  const sbNav = document.getElementById('sb-nav');
  sbNav.innerHTML = nav.map(n=>{
    let badge = '';
    if(n.badge==='submitted'){
      const c = visInspections().filter(i=>i.status==='submitted').length;
      if(c) badge = `<span class="cnt hot">${c}</span>`;
    }
    if(n.badge==='ncr-open'){
      const c = visNCRs().filter(n=>n.status!=='closed').length;
      if(c) badge = `<span class="cnt hot">${c}</span>`;
    }
    return `<div class="nav-item" data-page="${esc(n.id)}" onclick="navigate('${esc(n.id)}')">
      <span class="ni-icon">${ic(NAV_ICON[n.id]||'file')}</span>
      <span>${esc(n.label)}</span>${badge}
    </div>`;
  }).join('');

  const u = document.getElementById('user-info');
  u.innerHTML = `<div class="avatar" style="background:${esc(ME.color)}">${esc(ME.initials)}</div>
    <div><div class="user-name">${esc(ME.name)}</div>
    <div class="user-role">${roleLabel(ME.role)}</div></div>`;
}

function roleLabel(r){ return {lead:'Lead QC',qc:'QC',mer:'Merchandiser',admin:'Admin'}[r]||r; }

// Nhân sự QC → mở form "Thêm tài khoản" của trang Cài đặt (render bất đồng bộ, chờ nút #u-new).
window.openAddAccount = function(){
  navigate('settings');
  let n=0;const t=setInterval(()=>{const b=document.getElementById('u-new');if(b){clearInterval(t);b.click();}else if(++n>50)clearInterval(t);},100);
};

// ISO 6346: 4 chữ + 7 số, số cuối là check digit.
function normContainerNo(v){ return String(v||'').toUpperCase().replace(/[\s-]+/g,''); }
function isValidISO6346(v){
  const s=normContainerNo(v);
  if(!/^[A-Z]{4}\d{7}$/.test(s)) return false;
  const val=c=>{if(/\d/.test(c))return +c;let x=10+c.charCodeAt(0)-65;return x+Math.floor((x-1)/10);};
  let sum=0;for(let i=0;i<10;i++)sum+=val(s[i])*Math.pow(2,i);
  return (sum%11)%10===+s[10];
}
window.normContainerNo=normContainerNo;window.isValidISO6346=isValidISO6346;

function navigate(page){
  CURRENT_PAGE = page;
  document.querySelectorAll('.nav-item').forEach(el=>{
    el.classList.toggle('active', el.dataset.page===page);
  });
  closePanel();
  if(window.innerWidth<=860 && window.toggleSidebar) window.toggleSidebar(false);
  const renders = {
    dashboard: renderDashboard,
    pos: renderPOs,
    review: renderReview,
    ncr: renderNCR,
    capa: renderCAPAList,
    container: renderLoading,
    photos: ()=>window.renderPhotos(),
    'po-progress': renderPOProgress,
    staff: renderStaff,
    reports: renderReports,
    work: renderWork,
    inspections: renderInspections,
    catalog: renderCatalog,
    settings: renderSettings,
    more: ()=>window.renderMore()
  };
  if(renders[page]) renders[page]();
  else { setPage('?','<div class="empty-state"><div class="es-icon">🚧</div><p>Trang đang xây dựng</p></div>'); }
}

function setPage(title, html, actions=''){
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-sub').textContent = PAGE_SUB[CURRENT_PAGE]||'';document.getElementById('page-sub').style.fontStyle='';
  const RL={admin:'Admin',lead:'Lead QC',qc:'Nhân viên QC',mer:'Merchandiser'};
  document.getElementById('page-content').innerHTML = (CURRENT_PAGE==='dashboard'&&typeof ME!=='undefined'&&ME?`<div class="m-hi"><b>Xin chào, ${esc(ME.name||'')}</b><small>${RL[ME.role]||''}${ME.org&&ME.org!==RL[ME.role]?` · <span class="m-org">${esc(ME.org)}</span>`:''}</small></div>`:'')+html;
  document.getElementById('header-actions').innerHTML = actions;
}

// ═══════════════ HELPERS ═══════════════
function getUser(id){ return USERS.find(u=>u.id===id)||{name:id,initials:'?',color:'#999'}; }
function getPO(id){ return POS.find(p=>p.id===id)||{id,product:'?',factory:'?',buyer:'?',etd:'',qty:0,lines:[]}; }
function typeInfo(key){ return TYPES[key]||{code:'??',name:key}; }
function typeName(key){ return typeInfo(key).name||key; }
/* Each inspection type has its own colour; chips, pickers and list avatars use it. */
const TYPE_COLORS={WW:'#b45309',PLY:'#0f766e',DIR:'#1d4ed8',PIG:'#7c3aed',FIN:'#be123c',LCR:'#0369a1',UVC:'#a21caf',PHL:'#4d7c0f'};
function typeVar(key){ return `--tc:${TYPE_COLORS[key]||'#475569'}`; }
function typeAv(key){ const t=typeInfo(key); return `<span class="t-av" style="${typeVar(key)}" title="${esc(t.name)}">${esc((t.name||'?').trim().charAt(0).toUpperCase())}</span>`; }
function typeChip(key){ const t=typeInfo(key); return `<span class="type-chip t-col" title="${esc(t.name)}" style="white-space:nowrap;${typeVar(key)}">${esc(t.name)}</span>`; }
function statusBadge(s){ const m={pending:'Chờ bắt đầu',draft:'Bản nháp',submitted:'Chờ duyệt',approved:'Đã duyệt',rejected:'Bị trả lại'};
  return `<span class="badge ${s}">${m[s]||s}</span>`; }
function ncrBadge(s){ const m={open:'Đang mở','in-progress':'Đang xử lý',closed:'Đã đóng'};
  return `<span class="badge ${s}">${m[s]||s}</span>`; }
function sevBadge(s){ const m={critical:'Nghiêm trọng',major:'Lớn',minor:'Nhỏ'};
  return `<span class="badge ${s}">${m[s]||s}</span>`; }
function fmtDate(iso){ if(!iso) return '—'; const d=new Date(iso); return d.toLocaleDateString('vi-VN'); }
function timeAgo(iso){ if(!iso) return ''; const diff=Date.now()-new Date(iso).getTime();
  const h=Math.floor(diff/3600000); if(h<1) return 'vừa xong'; if(h<24) return `${h}h trước`;
  return `${Math.floor(h/24)} ngày trước`; }
function localISODate(d=new Date()){ const z=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }
function daysLeft(isoDate){ if(!isoDate) return null; const s=String(isoDate).slice(0,10); const p=s.split('-').map(Number); if(p.length<3||p.some(isNaN)) return null;  const t=new Date(); const a=Date.UTC(p[0],p[1]-1,p[2]), b=Date.UTC(t.getFullYear(),t.getMonth(),t.getDate()); return Math.round((a-b)/86400000); }
function avatarHtml(uid,size=28){ const u=getUser(uid);
  return `<div class="avatar" style="width:${size}px;height:${size}px;font-size:${size/2.5}px;background:${esc(u.color)}">${esc(u.initials)}</div>`; }
function initItems(key){
  const tpl = TEMPLATES[TYPE_TEMPLATE[key]||key]||[];
  return tpl.map(([id,label,spec,type])=>({id,label,spec,type:type||'visual',result:null,note:'',failDesc:'',severity:null,value:''}));
}
function passCount(items){ if(!items) return {pass:0,total:0};
  return {pass:items.filter(i=>i.result==='pass').length,total:items.length}; }

// ═══════════════ PHÂN QUYỀN & SCOPE (một giao diện chung) ═══════════════
// Mọi vai trò dùng chung màn hình; khác nhau ở DỮ LIỆU được xem và HÀNH ĐỘNG được phép.
function insPOIds(i){ return [i.poId, ...(i.pos||[])]; }
function myScope(){
  if(!ME) return {all:true};
  if(ME.role==='admin'||ME.role==='lead') return {all:true};
  let ins;
  if(ME.role==='qc') ins = DB.inspections.filter(i=>i.assignedTo===ME.id||(i.followers||[]).includes(ME.id));
  else /* mer */    ins = DB.inspections.filter(i=>(i.followers||[]).includes(ME.id));
  const poIds=new Set(); ins.forEach(i=>insPOIds(i).forEach(p=>poIds.add(p)));
  return {all:false, insIds:new Set(ins.map(i=>i.id)), poIds, readOnly:ME.role==='mer'};
}
function visInspections(){ const s=myScope(); return s.all?DB.inspections:DB.inspections.filter(i=>s.insIds.has(i.id)); }
function visPOs(){ const s=myScope(); return s.all?POS:POS.filter(p=>s.poIds.has(p.id)); }
function visNCRs(){ const s=myScope(); return s.all?DB.ncrs:DB.ncrs.filter(n=>s.poIds.has(n.poId)||n.createdBy===ME.id||(n.followers||[]).includes(ME.id)); }
function can(action){
  if(!ME) return false;
  const r=ME.role;
  if(r==='admin') return true;
  if(r==='mer') return false;                         // giám sát: chỉ xem
  if(r==='lead') return action!=='admin';             // lead: toàn quyền vận hành
  if(r==='qc') return ['createNCR','photo','submit','follow'].includes(action);
  return false;
}
// Quyền trong TỪNG phiếu (task): người nhận + người giao được sửa; follower chỉ xem.
function isAssignee(ins){ return !!ins && ins.assignedTo===ME.id; }
function isCreator(ins){ return !!ins && ins.createdBy===ME.id; }
function isFollower(o){ return !!o && (o.followers||[]).includes(ME.id); }
function canEditTask(ins){
  if(!ME||!ins) return false;
  if(ME.role==='admin') return true;
  if(ME.role==='lead') return isCreator(ins);            // Lead QC: chỉ phiếu do mình tạo
  if(ME.role==='qc') return isAssignee(ins);             // chỉ đúng người được giao
  return false;                                          // mer & follower: chỉ xem
}
function canManageNCR(){ return !!ME && (ME.role==='admin'||ME.role==='lead'); }
function openTask(id){ const ins=DB.inspections.find(i=>i.id===id); if(canEditTask(ins)) startInspection(id); else showInspDetail(id); }
window.openTask=openTask;
function dLeft(d){return d===0?'hôm nay':d<0?`quá hạn ${-d} ngày`:`còn ${d} ngày`}
window.dLeft=dLeft;
function scopeTag(){
  return '';
  const n=ME.role==='mer'?'Bạn đang theo dõi':'Được giao cho bạn';
  return `<span class="badge na" style="font-weight:500">🔒 ${n}</span>`;
}

// ═══════════════ TOAST ═══════════════
function toast(msg,type=''){
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = (type==='success'?'✓ ':type==='error'?'✗ ':'')+msg; // plain text: messages may carry user data / URL fragments
  document.getElementById('toast').appendChild(el);
  setTimeout(()=>el.remove(),3000);
}

// ═══════════════ MODAL ═══════════════
function openModal(html){ document.getElementById('modal-box').innerHTML=html; document.getElementById('modal-overlay').classList.add('show'); }
function closeModal(e){ if(!e||e.target===document.getElementById('modal-overlay')) { document.getElementById('modal-overlay').classList.remove('show'); } }

// ═══════════════ SIDE PANEL ═══════════════
function openPanel(title,html){
  document.getElementById('sp-title').textContent=title;
  document.getElementById('sp-body').innerHTML=html;
  document.getElementById('side-panel').classList.add('open');
  try{document.getElementById('side-panel').classList.toggle('full',localStorage.getItem('vhg-sp-full')==='1')}catch(e){}
  document.getElementById('sp-overlay').classList.add('show');
}
function closePanel(){ document.getElementById('side-panel').classList.remove('open'); document.getElementById('sp-overlay').classList.remove('show'); }
window.toggleSidebar = function(force){
  const sb=document.querySelector('.sidebar'); if(!sb) return;
  const bd=document.getElementById('sb-backdrop');
  const open = force===undefined ? !sb.classList.contains('open') : !!force;
  sb.classList.toggle('open', open);
  if(bd) bd.classList.toggle('show', open);
};

// ═══════════════ PAGES ═══════════════

// ── DASHBOARD (mọi vai trò, scope theo quyền) ──
function renderDashboard(){
  if(ME.role==='qc') return renderDashboardQC();
  if(ME.role==='mer') return renderDashboardMer();
  return renderDashboardLead();
}

function kpi(cls,label,val,page){
  if(/^\s*0\s*%?\s*$/.test(String(val))) cls+=' zero'; // F-4: 0 là trung tính (xám), không tô đỏ/xanh
  return `<div class="kpi-card ${cls}" ${page?`style="cursor:pointer" onclick="navigate('${page}')"`:''}><div class="kpi-label">${label}</div><div class="kpi-value">${val}</div></div>`;
}
// ── Theo dõi PO (dùng chung cho Tổng quan — thay cho module Tiến độ PO) ──
function poTrack(po){
  const ins=DB.inspections.filter(i=>insPOIds(i).includes(po.id));
  const openNCR=DB.ncrs.filter(n=>n.poId===po.id&&n.status!=='closed');
  const sub=ins.filter(i=>i.status==='submitted');
  const appr=ins.filter(i=>i.status==='approved');
  const rej=ins.filter(i=>i.status==='rejected');
  const pct=ins.length?Math.round(appr.length/ins.length*100):0;
  let label,color,pr;
  if(openNCR.length){label='Có vấn đề';color='var(--fail)';pr=0;}
  else if(rej.length){label='Bị trả lại';color='var(--fail)';pr=0;}
  else if(sub.length){label='Chờ duyệt';color='var(--warn)';pr=1;}
  else if(ins.length&&appr.length===ins.length){label='Hoàn tất';color='var(--pass)';pr=3;}
  else if(ins.length){label='Đang kiểm';color='var(--accent)';pr=2;}
  else {label='Chưa có phiếu';color='var(--muted)';pr=2;}
  return {ins,openNCR,sub,appr,rej,pct,label,color,pr,dl:daysLeft(po.etd)};
}
const poSort=(a,b)=>{const ta=poTrack(a),tb=poTrack(b);return ta.pr-tb.pr||ta.dl-tb.dl;};
function poTrackTable(pos,lim){
  const rows=[...pos].sort(poSort).map((po,ix)=>{const t=poTrack(po);
    return `<tr ${lim&&ix>=lim?'class="m-more"':''} onclick="showPODetail('${esc(po.id)}')" style="cursor:pointer">
      <td><strong>${esc(po.id)}</strong>${t.openNCR.length?` <span class="badge open" style="font-size:10px">${esc(t.openNCR.length)} NCR</span>`:''}</td>
      <td data-label="Sản phẩm">${esc(po.product)}<div style="font-size:11px;color:var(--muted)">${esc(po.factory)}</div></td>
      <td data-label="Tiến độ" class="rt-full" style="min-width:130px"><div class="progress-bar"><div class="progress-fill" style="width:${esc(t.pct)}%;background:${t.pct>=100?'var(--pass)':'var(--accent)'}"></div></div><div style="font-size:11px;color:var(--muted);margin-top:3px">${esc(t.appr.length)}/${esc(t.ins.length||0)} phiếu đạt</div></td>
      <td data-label="Trạng thái"><span class="badge" style="background:${esc(t.color)}1a;color:${esc(t.color)}">${esc(t.label)}</span></td>
      <td data-label="ETD" style="white-space:nowrap;color:${t.dl<7?'var(--fail)':'var(--muted)'}">${fmtDate(po.etd)}<span style="font-size:11px"> · ${t.dl>=0?`${dLeft(t.dl)}`:`quá hạn ${Math.abs(t.dl)}`}</span></td>
    </tr>`;}).join('')||`<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px">Không có PO trong phạm vi của bạn</td></tr>`;
  const more=lim&&pos.length>lim?`<button class="m-only m-allpo" onclick="navigate('pos')">Xem tất cả ${esc(pos.length)} PO ›</button>`:'';
  return `<div class="tbl-wrap"><table class="rt"><thead><tr><th>PO#</th><th>Sản phẩm / Nhà máy</th><th>Tiến độ</th><th>Trạng thái</th><th>ETD</th></tr></thead><tbody>${rows}</tbody></table></div>`+more;
}

// QC: việc cần làm, bị trả lại nổi bật, vấn đề liên quan
function renderDashboardQC(){
  const assigned = DB.inspections.filter(i=>i.assignedTo===ME.id);
  const following = DB.inspections.filter(i=>i.assignedTo!==ME.id && (i.followers||[]).includes(ME.id));
  const todo = assigned.filter(i=>['pending','draft'].includes(i.status));
  const rejected = assigned.filter(i=>i.status==='rejected');
  const waiting = assigned.filter(i=>i.status==='submitted');
  const myNCR = visNCRs().filter(n=>n.status!=='closed');
  const row = (ins,tag,view)=>{const po=getPO(ins.poId);const dl=daysLeft(ins.dueDate);const over=dl<0;
    return `<div class="card task-row" style="display:flex;align-items:center;gap:14px;cursor:pointer" onclick="${view?`showInspDetail('${esc(ins.id)}')`:`startInspection('${esc(ins.id)}')`}">
      ${typeAv(ins.type)}${typeChip(ins.type)}
      <div style="flex:1;min-width:0"><div style="font-weight:600">${esc(ins.poId)}<span class="tr-pd"><i> · </i>${esc(po.product)}</span></div>
      <div style="font-size:12px;color:var(--muted);margin-top:2px">${esc(po.factory)} · ${esc(getUser(ins.assignedTo).name)} · Hạn ${fmtDate(ins.dueDate)} ${over&&!view?`<span style="color:var(--fail);font-weight:600">· quá hạn ${Math.abs(dl)} ngày</span>`:`· ${dLeft(dl)}`}</div></div>
      ${tag}
      <button class="btn task-go ${view?'btn-outline':'btn-primary'} btn-sm">${view?'Xem':ins.status==='rejected'?'Sửa lại →':ins.status==='draft'?'Tiếp tục →':'Bắt đầu →'}</button>
    </div>`;};
  const rejHtml = rejected.map(i=>row(i,'<span class="badge rejected">Bị trả lại</span>')).join('');
  const todoHtml = todo.map(i=>row(i,'')).join('')||'<div class="empty-state"><div class="es-icon">🎉</div><p>Không còn việc chờ làm</p></div>';
  const followHtml = following.map(i=>row(i,'<span class="badge na">👁 Theo dõi</span>',true)).join('');
  const ncrHtml = myNCR.map(n=>`<div class="card task-row" style="display:flex;align-items:center;gap:12px;cursor:pointer" onclick="showNCRDetail('${esc(n.id)}')">${sevBadge(n.severity)}<div style="flex:1;min-width:0"><div style="font-weight:600">${esc(n.id)} · ${esc(n.poId)}</div><div style="font-size:12px;color:var(--muted)">${esc((n.desc||'').substring(0,70))}…</div></div>${ncrBadge(n.status)}</div>`).join('')||'<div style="color:var(--muted);font-size:13px;padding:8px 0">Không có vấn đề liên quan</div>';
  setPage('Tổng quan', `
    <div class="kpi-row">
      ${kpi('teal','Việc cần làm',todo.length,'inspections')}
      ${kpi(rejected.length?'red':'','Bị trả lại',rejected.length,'inspections')}
      ${kpi('orange','Chờ duyệt',waiting.length,'inspections')}
      ${kpi(myNCR.length?'red':'','Vấn đề',myNCR.length,'ncr')}
    </div>
    ${rejected.length?`<div class="section-title" style="color:var(--fail)">⚠ Bị trả lại — cần sửa &amp; nộp lại</div>${rejHtml}`:''}
    <div class="section-title" ${rejected.length?'style="margin-top:20px"':''}>Việc cần làm</div>
    ${todoHtml}
    ${following.length?`<div class="section-title" style="margin-top:20px">Đang theo dõi <span style="font-weight:400;color:var(--muted);font-size:12px">(chỉ xem)</span></div>${followHtml}`:''}
    <div class="section-title" style="margin-top:20px">Vấn đề liên quan</div>
    ${ncrHtml}
  `, scopeTag());
}

// Merchandiser: báo cáo theo dõi PO (chỉ xem, PO có vấn đề xếp trên)
function renderDashboardMer(){
  const pos = visPOs();
  const tr = pos.map(poTrack);
  const withProblem = tr.filter(t=>t.pr===0).length;
  const waiting = tr.filter(t=>t.sub.length).length;
  const done = tr.filter(t=>t.label==='Hoàn tất').length;
  setPage('Tổng quan', `
    <div class="kpi-row">
      ${kpi('teal','PO theo dõi',pos.length)}
      ${kpi(withProblem?'red':'','PO có vấn đề',withProblem,'ncr')}
      ${kpi('orange','Đang chờ duyệt',waiting)}
      ${kpi('green','Đã hoàn tất',done)}
    </div>
    <div class="section-title">PO đang theo dõi</div>
    ${poTrackTable(pos)}
  `, scopeTag());
}

// Lead / Admin: cần duyệt + vấn đề mở (toàn hệ thống)
function renderDashboardLead(){
  const submitted = DB.inspections.filter(i=>i.status==='submitted');
  const ncrOpen = DB.ncrs.filter(n=>n.status==='open');
  const thisWeek = DB.inspections.filter(i=>i.approvedAt && Date.now()-new Date(i.approvedAt).getTime()<7*86400000);
  const all = DB.inspections.filter(i=>['approved','rejected'].includes(i.status));
  const passRate = all.length ? Math.round(DB.inspections.filter(i=>i.status==='approved').length/all.length*100) : 0;

  const cards = submitted.map(ins=>{
    const po=getPO(ins.poId), u=getUser(ins.assignedTo);
    const hasNCR = DB.ncrs.some(n=>n.inspId===ins.id&&n.status!=='closed');
    return `<div class="card task-row" style="display:flex;align-items:center;gap:14px;cursor:pointer" onclick="showInspDetail('${esc(ins.id)}')">
      ${typeAv(ins.type)}${typeChip(ins.type)}
      <div style="flex:1">
        <div style="font-weight:600">${esc(ins.poId)}${hasNCR?' <span class="badge open m-in">NCR</span>':''}<span class="tr-pd"><i> · </i>${esc(po.product)}</span></div>
        <div style="font-size:12px;color:var(--muted);margin-top:2px">${esc(u.name)} · Nộp ${timeAgo(ins.submittedAt)}</div>
      </div>
      ${hasNCR?'<span class="badge open" style="font-size:10px">NCR mở</span>':''}
      <button class="btn btn-success btn-sm tr-b1" onclick="event.stopPropagation();quickApprove('${esc(ins.id)}')">✓ Duyệt</button>
      <button class="btn btn-outline btn-sm" onclick="event.stopPropagation();showRejectModal('${esc(ins.id)}')">✗ Trả lại</button>
    </div>`;
  }).join('') || '<div class="empty-state"><div class="es-icon">✅</div><p>Không có phiếu chờ duyệt</p></div>';

  const ncrCards = ncrOpen.map(n=>{
    const po=getPO(n.poId);
    return `<div class="card task-row" style="display:flex;align-items:center;gap:12px;cursor:pointer" onclick="showNCRDetail('${esc(n.id)}')">
      ${sevBadge(n.severity)}
      <div style="flex:1">
        <div style="font-weight:600">${esc(n.id)} · ${esc(n.poId)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:2px">${esc(n.desc.substring(0,60))}...</div>
      </div>
      <span style="font-size:11px;color:var(--muted)">${timeAgo(n.createdAt)}</span>
      <button class="btn btn-outline btn-sm task-go">Xem</button>
    </div>`;
  }).join('') || '<div style="color:var(--muted);font-size:13px;padding:12px 0">Không có vấn đề mở</div>';

  setPage('Tổng quan', dashLeadMobileA(submitted,ncrOpen,thisWeek,all,passRate)+`<div class="dA-desk">
    <div class="kpi-row">
      ${kpi('orange','Chờ duyệt',esc(submitted.length))}
      ${kpi('red','Vấn đề mở',esc(ncrOpen.length))}
      ${kpi('teal','Phiếu tuần này',esc(thisWeek.length))}
      ${kpi('green','Tỷ lệ đạt',(passRate)+'%')}
    </div>
    <div class="section-title">Cần duyệt ngay</div>
    ${cards}
    <div class="section-title" style="margin-top:20px">Theo dõi PO</div>
    ${poTrackTable(visPOs(),5)}
    <div class="section-title" style="margin-top:20px">Vấn đề chưa đóng</div>
    ${ncrCards}
  </div>`);
}
// Mẫu A (mobile): dải 4 số mảnh → "Cần duyệt ngay" → "PO sắp giao". Chỉ số cần chú ý mới tô cam.
function dashLeadMobileA(submitted,ncrOpen,thisWeek,all,passRate){
  const chev='<svg class="da-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  const tic=t=>`<span class="da-tic" style="${typeVar(t)}">${esc((typeName(t)||t).charAt(0))}</span>`;
  const rev=submitted.slice().sort((a,b)=>String(a.submittedAt).localeCompare(String(b.submittedAt))).slice(0,5).map(i=>{
    const pc=passCount(i.checklistItems), miss=(i.checklistItems||[]).filter(c=>!c.result).length;
    const ncr=DB.ncrs.some(n=>n.inspId===i.id&&n.status!=='closed'), over=i.dueDate&&daysLeft(i.dueDate)<0;
    return `<button type="button" class="da-row" onclick="showInspDetail('${esc(i.id)}')">${tic(i.type)}<span class="da-tx"><span class="da-t1">${esc(typeName(i.type))} · ${esc(i.poId)}</span><span class="da-t2">${esc(getUser(i.assignedTo).name)} · nộp ${timeAgo(i.submittedAt)}${over?' · <b class="da-over">quá hạn</b>':''}</span></span>${ncr?'<span class="da-pill p-issue">NCR</span>':miss?`<span class="da-pill p-warn">thiếu ${miss}</span>`:''}${pc.total?`<span class="da-score">${esc(pc.pass)}/${esc(pc.total)}</span>`:''}${chev}</button>`;
  }).join('');
  const soon=visPOs().filter(po=>po.etd&&daysLeft(po.etd)<=7&&poState(po)!=='done').sort((a,b)=>daysLeft(a.etd)-daysLeft(b.etd)).slice(0,5).map(daPORow).join('');
  const empty=(h,p,btn)=>`<div class="da-empty"><b>${h}</b><span>${p}</span>${btn||''}</div>`;
  const hot=n=>n>0?' class="hot"':'';
  return `<div class="dA">
    <div class="da-strip"><div${hot(submitted.length)}><b>${esc(submitted.length)}</b><small>Chờ duyệt</small></div><div${hot(ncrOpen.length)}><b>${esc(ncrOpen.length)}</b><small>Vấn đề mở</small></div><div><b>${esc(thisWeek.length)}</b><small>Phiếu tuần</small></div><div><b>${all.length?passRate+'%':'—'}</b><small>Tỷ lệ đạt</small></div></div>
    <div class="da-sec"><div class="da-h"><h3>Cần duyệt ngay</h3>${submitted.length>5?`<button type="button" class="da-link" onclick="navigate('review')">Xem tất cả ${esc(submitted.length)}</button>`:''}</div>
      <div class="da-card">${rev||empty('Không có phiếu chờ duyệt','Phiếu QC nộp sẽ hiện ở đây để bạn duyệt.')}</div></div>
    ${daTeam()}
    <div class="da-sec"><div class="da-h"><h3>PO sắp giao</h3><button type="button" class="da-link" onclick="navigate('pos')">Tất cả PO</button></div>
      <div class="da-card">${soon||empty('Không có PO giao trong 7 ngày tới','PO trễ hoặc sắp tới hạn sẽ hiện ở đây.')}</div></div>
  </div>`;
}
// O-2: "Đội QC" — ai đang quá hạn / ôm nhiều việc, bấm vào xem & điều chuyển
function daTeam(){
  const qcs=USERS.filter(u=>u.role==='qc'&&u.active!==false).map(u=>{
    const mine=DB.inspections.filter(i=>i.assignedTo===u.id&&['pending','draft','rejected'].includes(i.status));
    const over=mine.filter(i=>i.dueDate&&daysLeft(i.dueDate)<0).length;
    return {u,act:mine.length,over};
  }).filter(r=>r.act).sort((a,b)=>b.over-a.over||b.act-a.act);
  if(!qcs.length) return '';
  const rows=qcs.slice(0,4).map(r=>`<button type="button" class="da-row" data-uid="${esc(r.u.id)}" onclick="openStaffFromDash(this.dataset.uid)">${avatarHtml(r.u.id,36)}<span class="da-tx"><span class="da-t1">${esc(r.u.name)}${r.u.org?` <span class="da-pill p-none">${esc(r.u.org)}</span>`:''}</span><span class="da-t2">${esc(r.act)} việc đang làm${r.over?` · <b class="da-over">${esc(r.over)} quá hạn</b>`:''}</span></span><svg class="da-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>`).join('');
  return `<div class="da-sec"><div class="da-h"><h3>Đội QC</h3><button type="button" class="da-link" onclick="navigate('staff')">Nhân sự QC</button></div><div class="da-card">${rows}</div></div>`;
}
function openStaffFromDash(uid){ navigate('staff'); if(window.showStaffTasks) showStaffTasks(uid); }
function daPORow(po){
  const ST={issue:['p-issue','Có vấn đề'],none:['p-none','Chưa có phiếu'],progress:['p-prog','Đang kiểm'],done:['p-done','Hoàn tất']};
  const st=ST[poState(po)], dl=daysLeft(po.etd), ins=DB.inspections.filter(i=>insPOIds(i).includes(po.id)), ap=ins.filter(i=>i.status==='approved').length;
  return `<button type="button" class="da-row" onclick="showPODetail('${esc(po.id)}')"><span class="da-tx"><span class="da-t1">${esc(po.id)} <span class="da-pill ${st[0]}">${st[1]}</span></span><span class="da-t2">${esc(po.product)}</span><span class="da-t2">${esc(po.factory)} · ETD ${fmtDate(po.etd)}${dl==null?'':dl<0?` · <b class="da-over">trễ ${-dl} ngày</b>`:dl<=7?` · còn ${dl} ngày`:''} · ${esc(ap)}/${esc(ins.length)} phiếu</span></span><svg class="da-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>`;
}

// ── PO LIST (LEAD) ──
function renderPOs(){
  const list = visPOs();
  const assign = can('assign');
  const rows = list.map(po=>{
    const insps = DB.inspections.filter(i=>insPOIds(i).includes(po.id));
    const hasNCR = DB.ncrs.some(n=>n.poId===po.id&&n.status!=='closed');
    const dl = daysLeft(po.etd);
    const etdColor = dl<7?'var(--fail)':dl<14?'var(--warn)':'var(--pass)';
    return `<tr onclick="showPODetail('${esc(po.id)}')">
      <td><strong>${esc(po.id)}</strong>${hasNCR?' <span class="badge open" style="font-size:10px">NCR</span>':''}</td>
      <td>${esc(po.product)}</td>
      <td>${esc(po.factory)}</td>
      <td>${esc(po.buyer)}</td>
      <td><span style="color:${etdColor};font-weight:600">${fmtDate(po.etd)}</span><div style="font-size:11px;color:var(--muted)">${dLeft(dl)}</div></td>
      <td>${esc(insps.length)} phiếu</td>
      ${assign?`<td><button class="btn btn-primary btn-sm" onclick="event.stopPropagation();openCreateInsp('${esc(po.id)}')">+ Tạo kiểm tra</button></td>`:'<td style="color:var(--muted)">—</td>'}
    </tr>`;
  }).join('')||`<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:24px">${ME.role==='mer'?'Chưa có PO nào bạn theo dõi':ME.role==='qc'?'Chưa có PO nào được giao cho bạn':'Chưa có PO'}</td></tr>`;

  setPage('Purchase Orders', `
    <div class="tbl-wrap">
      <table>
        <thead><tr><th>PO#</th><th>Sản phẩm</th><th>Nhà máy</th><th>Người mua</th><th>ETD</th><th>Phiếu KT</th><th>Hành động</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `, `${scopeTag()} ${assign?`<button class="btn btn-outline" onclick="openCreatePO()">+ Tạo PO</button> <button class="btn btn-primary" onclick="openCreateInsp(null)">+ Tạo phiếu kiểm tra</button>`:''}`);
}

function showPODetail(poId){
  const po = getPO(poId);
  const insps = DB.inspections.filter(i=>i.poId===poId);
  const dl = daysLeft(po.etd);
  const rows = insps.map(ins=>{
    const u = getUser(ins.assignedTo);
    const pc = passCount(ins.checklistItems);
    return `<tr onclick="showInspDetail('${esc(ins.id)}')">
      <td><strong>${esc(ins.id)}</strong></td>
      <td>${typeChip(ins.type)}</td>
      <td>${avatarHtml(ins.assignedTo)} <span style="font-size:12px;margin-left:6px">${esc(u.name)}</span></td>
      <td>${fmtDate(ins.dueDate)}</td>
      <td>${ins.checklistItems?`${esc(pc.pass)}/${esc(pc.total)}`:'—'}</td>
      <td>${statusBadge(ins.status)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px">Chưa có phiếu</td></tr>';

  openPanel(`PO ${po.id}`, `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px">
      <div class="info-row" style="display:block"><div class="info-label">Sản phẩm</div><div class="info-value">${esc(po.product)}</div></div>
      <div class="info-row" style="display:block"><div class="info-label">Nhà máy</div><div class="info-value">${esc(po.factory)}</div></div>
      <div class="info-row" style="display:block"><div class="info-label">Người mua</div><div class="info-value">${esc(po.buyer)}</div></div>
      <div class="info-row" style="display:block"><div class="info-label">ETD</div><div class="info-value" style="color:${dl<7?'var(--fail)':'var(--text)'}">${fmtDate(po.etd)} (${dLeft(dl)})</div></div>
    </div>
    <div class="section-title" style="margin:0 0 12px">PO Lines <span class="pd-cnt">${esc(L.length)} dòng · ${(po.qty||0).toLocaleString('vi-VN')} tổng</span></div>
    <div class="tbl-wrap" style="margin-bottom:20px">
      <table><thead><tr><th>#</th><th>Item code</th><th>Product name</th><th style="text-align:right">Quantity</th></tr></thead>
      <tbody>${(po.lines||[]).map(l=>`<tr><td>${esc(l.no)}</td><td><strong>${esc(l.code)}</strong></td><td>${esc(l.name)}</td><td style="text-align:right">${l.qty.toLocaleString('vi-VN')} ${esc(l.unit)}</td></tr>`).join('')||'<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:20px">Chưa có PO line</td></tr>'}</tbody></table>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <div class="section-title" style="margin:0">Lịch sử kiểm tra</div>
      ${can('assign')?`<button class="btn btn-primary btn-sm" onclick="openCreateInspFromPO('${poId}')">+ Tạo phiếu</button>`:''}
    </div>
    <div class="tbl-wrap">
      <table><thead><tr><th>Mã</th><th>Loại</th><th>QC</th><th>Hạn</th><th>Đạt</th><th>TT</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>
  `);
}

// ── CREATE INSPECTION MODAL ──
function openCreateInsp(poId){
  if(!can('assign')){ toast('Chỉ Lead/Admin được tạo & giao phiếu','error'); return; }
  CI_RETURN_PO = null;
  const poOptions = POS.map(p=>`<option value="${esc(p.id)}" ${p.id===poId?'selected':''}>${esc(p.id)} — ${esc(p.product)}</option>`).join('');
  const qcOptions = USERS.filter(u=>u.role==='qc').map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');
  const typeChips = Object.keys(TYPES).map(k=>{
    const t = TYPES[k];
    return `<div class="type-sel t-col" data-type="${k}" style="${typeVar(k)}" onclick="selectType(this,'${k}')"><span class="ts-n">${esc(t.name)}</span></div>`;
  }).join('');
  const tomorrow = new Date(Date.now()+86400000).toISOString().split('T')[0];

  openModal(`
    <div class="modal-title">Tạo phiếu kiểm tra</div>
    <div class="modal-sub" id="ci-sub">${poId?`PO ${esc(poId)} · ${esc(getPO(poId).product)}`:''}</div>
    ${!poId?`<div class="form-group"><label class="form-label">Purchase Order *</label>
      <div class="po-pick"><input class="form-input" id="ci-po-q" autocomplete="off" placeholder="Tìm PO, sản phẩm, nhà máy…" oninput="poPick(this.value)" onfocus="poPick(this.value,1)" onblur="hideSoon('ci-po-l')"><div class="po-pick-l" id="ci-po-l" hidden></div></div>
      <select class="form-select" id="ci-po" hidden>${poOptions}</select></div>`:''}
    <div class="form-group">
      <label class="form-label">Loại kiểm tra *</label>
      <div class="type-chips-grid" id="type-grid">${typeChips}</div>
      <input type="hidden" id="ci-type">
    </div>
    <div class="ci-2col">
    <div class="form-group">
      <label class="form-label">Phân công cho *</label>
      <select class="form-select" id="ci-qc">${qcOptions}</select>
    </div>
    <div class="form-group">
      <label class="form-label">Hạn hoàn thành *</label>
      <input type="date" class="form-input" id="ci-due" value="${tomorrow}" min="${tomorrow}">
    </div>
    </div>
    <div class="form-group">
      <label class="form-label">Ghi chú</label>
      <textarea class="form-textarea" id="ci-note" rows="2" placeholder="Yêu cầu đặc biệt (nếu có)"></textarea>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="cancelCreateInsp()">Hủy</button>
      <button class="btn btn-primary" onclick="submitCreateInsp('${poId||''}')">Tạo phiếu →</button>
    </div>
  `);
}

// Opened from a PO panel → Hủy returns to that PO instead of the page underneath.
let CI_RETURN_PO = null;
function openCreateInspFromPO(poId){
  closePanel();
  openCreateInsp(poId);
  CI_RETURN_PO = poId;
}
function cancelCreateInsp(){
  const back = CI_RETURN_PO;
  CI_RETURN_PO = null;
  closeModal();
  if(back && getPO(back)) showPODetail(back);
}

function selectType(el,type){
  document.querySelectorAll('.type-sel').forEach(e=>e.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('ci-type').value = type;
}

function submitCreateInsp(fixedPoId){
  const poId = fixedPoId || document.getElementById('ci-po')?.value;
  const type = document.getElementById('ci-type').value;
  const qcId = document.getElementById('ci-qc').value;
  const due = document.getElementById('ci-due').value;
  if(!poId||!type||!qcId||!due){ toast('Vui lòng điền đầy đủ thông tin','error'); return; }
  const qcUser = USERS.find(u=>u.id===qcId);
  const id = window.__vhg.newId('INS');
  DB.inspections.push({id,type,poId,assignedTo:qcId,createdBy:ME.id,dueDate:due,createdAt:new Date().toISOString(),
    status:'pending',submittedAt:null,checklistItems:null,note:document.getElementById('ci-note').value});
  saveDB();
  closeModal();
  toast(`Đã giao việc cho ${qcUser.name} ✓`,'success');
  renderSidebar();
  if(CURRENT_PAGE==='pos') renderPOs();
  else if(CURRENT_PAGE==='dashboard') renderDashboard();
}

// ── REVIEW QUEUE (LEAD) ──
// UX-4: thanh lọc dùng chung (ô tìm + chip) cho PO / NCR / Duyệt — vẽ lại cả trang để thẻ mobile khớp bộ lọc.
const LIST_F={ncr:{st:'all',q:''},review:{st:'all',q:''}};
function listFilterBar(key,chips,total,cntFn,ph){
  const F=LIST_F[key];
  return `<div class="po-filter"><input class="form-input" id="lf-q-${key}" type="search" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(F.q)}" data-k="${key}" oninput="searchList(this.dataset.k,this.value)">
    <div class="po-chips" role="tablist">${chips.map(([k,l])=>`<button type="button" role="tab" aria-selected="${F.st===k}" class="po-chip ${F.st===k?'on':''}" data-k="${key}" data-v="${k}" onclick="setListFilter(this.dataset.k,this.dataset.v)">${l} <span>${k==='all'?total:cntFn(k)}</span></button>`).join('')}</div></div>`;
}
function rerenderList(key){ (key==='ncr'?renderNCR:renderReview)(); }
function setListFilter(key,v){ if(!LIST_F[key])return; LIST_F[key].st=v; rerenderList(key); }
function searchList(key,q){ if(!LIST_F[key])return; LIST_F[key].q=q; rerenderList(key); const el=document.getElementById('lf-q-'+key); if(el){el.focus();el.setSelectionRange(q.length,q.length);} }
const lfHit=(q,parts)=>!q||parts.join(' ').toLowerCase().includes(q);

function renderReview(){
  const all = DB.inspections.filter(i=>i.status==='submitted');
  if(!all.length){
    setPage('Phiếu chờ duyệt','<div class="empty-state"><div class="es-icon">✅</div><p><b>Không có phiếu nào chờ duyệt</b></p><p style="color:var(--muted);font-size:13px">Phiếu QC nộp sẽ hiện ở đây.</p></div>');
    return;
  }
  const F=LIST_F.review, q=F.q.trim().toLowerCase();
  const info=ins=>{const pc=passCount(ins.checklistItems);return {pct:pc.total?Math.round(pc.pass/pc.total*100):0,ncr:DB.ncrs.some(n=>n.inspId===ins.id&&n.status!=='closed'),fail:(ins.checklistItems||[]).some(c=>c.result==='fail'),over:ins.dueDate&&daysLeft(ins.dueDate)<0};};
  const cat={ncr:i=>info(i).ncr,fail:i=>info(i).fail,ok:i=>!info(i).fail&&!info(i).ncr,over:i=>info(i).over};
  const types=[...new Set(all.map(i=>i.type))];
  const chips=[['all','Tất cả'],['fail','Có lỗi'],['ncr','Có NCR'],['ok','Đạt hết'],['over','Quá hạn'],...types.map(t=>['t:'+t,typeName(t)])];
  const cnt=k=>k.startsWith('t:')?all.filter(i=>i.type===k.slice(2)).length:all.filter(cat[k]).length;
  const submitted=all.filter(i=>(F.st==='all'||(F.st.startsWith('t:')?i.type===F.st.slice(2):cat[F.st]&&cat[F.st](i)))&&lfHit(q,[i.id,i.poId,getPO(i.poId).product,getUser(i.assignedTo).name,typeName(i.type)]));
  const rows = submitted.map(ins=>{
    const u=getUser(ins.assignedTo), {pct,ncr:hasNCR}=info(ins);
    return `<tr onclick="showInspDetail('${esc(ins.id)}')">
      <td><strong>${esc(ins.id)}</strong></td>
      <td data-label="Loại">${typeChip(ins.type)}</td>
      <td data-label="PO">${esc(getPO(ins.poId).id)}</td>
      <td data-label="QC">${esc(u.name)}</td>
      <td data-label="Nộp lúc">${timeAgo(ins.submittedAt)}</td>
      <td data-label="Điểm"><span style="font-weight:700;color:${pct>=80?'var(--pass)':pct>=60?'var(--warn)':'var(--fail)'}">${pct}%</span></td>
      <td class="rt-act" style="display:flex;gap:6px;align-items:center">
        ${hasNCR?'<span class="badge open" style="font-size:10px;flex:none">NCR</span>':''}
        <button class="btn btn-success btn-sm tr-b1" onclick="event.stopPropagation();quickApprove('${esc(ins.id)}')">✓ Duyệt</button>
        <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();showRejectModal('${esc(ins.id)}')">✗ Trả lại</button>
      </td>
    </tr>`;
  }).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">Không có phiếu khớp bộ lọc</td></tr>`;

  setPage('Phiếu chờ duyệt',`
    ${all.length>2?listFilterBar('review',chips,all.length,cnt,'Tìm mã phiếu, PO, QC, sản phẩm…'):''}
    <div class="tbl-wrap">
      <table class="rt">
        <thead><tr><th>Mã phiếu</th><th>Loại</th><th>PO</th><th>QC</th><th>Nộp lúc</th><th>Điểm</th><th>Hành động</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `);
}
function showInspDetail(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(!ins) return;
  const po=getPO(ins.poId), u=getUser(ins.assignedTo);
  const hasNCR = DB.ncrs.filter(n=>n.inspId===ins.id&&n.status!=='closed');
  const pc = passCount(ins.checklistItems);
  const pct = pc.total?Math.round(pc.pass/pc.total*100):0;

  const checklist = ins.checklistItems ? ins.checklistItems.map(item=>{
    const r = item.result;
    const badge = r==='pass'?`<span class="badge pass">ĐẠT</span>`:r==='fail'?`<span class="badge fail">KHÔNG ĐẠT</span>`:r==='na'?`<span class="badge na">N/A</span>`:`<span class="badge draft">Chưa</span>`;
    return `<div class="review-item">
      <div style="flex:1"><div class="ri-label">${esc(item.label)}</div>${item.note?`<div class="ri-note">${esc(item.note)}</div>`:''}</div>
      ${badge}
    </div>`;
  }).join('') : '<div style="color:var(--muted);font-size:13px">Chưa bắt đầu kiểm tra</div>';

  const ncrWarning = hasNCR.length ? `<div class="ncr-warn">
    <span class="warn-icon">⚠️</span>
    <div class="warn-text"><strong>Có ${esc(hasNCR.length)} NCR chưa đóng</strong>
    ${hasNCR.map(n=>`${esc(n.id)}: ${esc((n.desc||'').substring(0,50))}...`).join('<br>')}
    </div></div>` : '';

  const pcFail = (ins.checklistItems||[]).filter(c=>c.result==='fail').length;
  const pcMiss = (ins.checklistItems||[]).filter(c=>!c.result).length;
  const decisionBtns = (ins.status==='submitted' && can('approve')) ? `
    <div class="decide"><div class="decide-h"><b>Quyết định</b><small>Phiếu nộp ${fmtDate(ins.submittedAt)}</small></div>
    <div class="decide-b">
      <div class="decide-st ${pcFail||hasNCR.length?'bad':pcMiss?'warn':'good'}"><strong>Hệ thống: ${pcFail?'Không đạt':pcMiss?'Chưa đủ tiêu chí':'Đạt'}</strong><br>${pcFail} tiêu chí không đạt${pcMiss?` · ${pcMiss} chưa đánh giá`:''} · ${esc(hasNCR.length)} NCR mở</div>
      <button class="btn btn-success" onclick="quickApprove('${id}')">✓ Duyệt kết quả</button>
      ${hasNCR.length?`<button class="btn btn-warn" onclick="approveException('${id}')">⚡ Duyệt ngoại lệ</button>`:''}
      <button class="btn btn-outline" style="color:var(--red)" onclick="showRejectModal('${id}')">↶ Trả lại</button>
      <div class="decide-note">Duyệt sẽ lưu lịch sử phiên kiểm, liên kết kết quả với PO và cho phép xuất báo cáo theo mẫu.</div>
    </div></div>` : ins.status==='approved'?'<div class="badge approved" style="margin-top:12px">Đã duyệt '+fmtDate(ins.approvedAt)+'</div>':
    ins.status==='rejected'?`<div style="margin-top:12px"><span class="badge rejected">Đã trả lại</span><div style="font-size:12px;color:var(--muted);margin-top:4px">Lý do: ${esc(ins.rejectReason||'—')}</div></div>`:
    ins.status==='submitted'?`<div class="badge submitted" style="margin-top:12px">Đã nộp · chờ Lead duyệt</div>`:'';

  openPanel(`Chi tiết: ${id}`, `
    <div class="score-head">
      <div class="ring" style="--p:${pct};--c:${pct>=80?'var(--green-fill)':pct>=60?'var(--amber-fill)':'var(--red-fill)'}"><b>${pct}%</b></div>
      <div style="min-width:0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${typeChip(ins.type)}<strong>${esc(TYPES[ins.type]?.name||'')}</strong></div>
      <div style="color:var(--muted);font-size:13px;margin-top:4px">${esc(po.id)} · ${esc(u.name)} · Đạt ${esc(pc.pass)}/${esc(pc.total)} tiêu chí</div></div>
    </div>
    ${ncrWarning}
    <div class="section-title">Checklist</div>
    ${checklist}
    ${decisionBtns}
    ${ins.checklistItems?`<div style="margin-top:12px"><button class="btn btn-outline btn-sm" onclick="printReport('${id}')">📄 Xuất PDF (BM-VHGLF-02)</button></div>`:''}
  `);
}

// Pentest PT-01/PT-09: approval only for an approver, only for a submitted form, never one's own inspection.
function approveGuard(ins){
  if(!ins || !can('approve') || ins.status!=='submitted') return false;
  if(ins.assignedTo===ME.id && ME.role!=='admin'){ toast('Không được tự duyệt phiếu do chính mình kiểm tra','error'); return false; }
  return true;
}
function quickApprove(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(!approveGuard(ins)) return;
  const hasNCR = DB.ncrs.some(n=>n.inspId===id&&n.status!=='closed');
  if(hasNCR){
    openModal(`<div class="modal-title">⚠️ NCR chưa đóng</div>
      <div style="color:var(--muted);font-size:13px;margin:12px 0">Phiếu này có NCR chưa đóng. Bạn vẫn muốn duyệt?</div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="closeModal()">Hủy</button>
        <button class="btn btn-warn" onclick="approveException('${id}')">Duyệt ngoại lệ</button>
      </div>`);
    return;
  }
  ins.status='approved'; ins.approvedAt=new Date().toISOString();
  saveDB(); closePanel(); toast('Đã duyệt phiếu ✓','success'); renderSidebar();
  if(CURRENT_PAGE==='review') renderReview();
  else if(CURRENT_PAGE==='dashboard') renderDashboard();
}

function approveException(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(!approveGuard(ins)) return;
  ins.status='approved'; ins.approvedAt=new Date().toISOString();
  saveDB(); closeModal(); closePanel(); toast('Đã duyệt ngoại lệ','success'); renderSidebar();
  if(CURRENT_PAGE==='review') renderReview();
  else if(CURRENT_PAGE==='dashboard') renderDashboard();
}

function showRejectModal(id){
  openModal(`<div class="modal-title">Trả lại phiếu</div>
    <div class="modal-sub">Phiếu ${id} sẽ được trả lại cho QC để bổ sung.</div>
    <div class="form-group">
      <label class="form-label">Lý do trả lại *</label>
      <textarea class="form-textarea" id="reject-reason" placeholder="Nêu rõ lý do để QC biết cần sửa gì..."></textarea>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="closeModal()">Hủy</button>
      <button class="btn btn-danger" onclick="submitReject('${id}')">✗ Trả lại</button>
    </div>`);
}

function submitReject(id){
  const reason = document.getElementById('reject-reason').value.trim();
  if(!reason){ toast('Vui lòng nhập lý do','error'); return; }
  const ins = DB.inspections.find(i=>i.id===id);
  if(ins){ ins.status='rejected'; ins.rejectReason=reason; saveDB(); }
  closeModal(); closePanel(); toast('Đã trả lại phiếu','error'); renderSidebar();
  if(CURRENT_PAGE==='review') renderReview();
  else if(CURRENT_PAGE==='dashboard') renderDashboard();
}

// ── NCR LIST ──
function renderNCR(){
  const all = visNCRs(), F=LIST_F.ncr, q=F.q.trim().toLowerCase();
  const chips=[['all','Tất cả'],['open','Đang mở'],['in-progress','Đang xử lý'],['closed','Đã đóng'],['sev:critical','Nghiêm trọng'],['sev:major','Lớn'],['sev:minor','Nhỏ']];
  const m=(n,k)=>k.startsWith('sev:')?n.severity===k.slice(4):n.status===k;
  const cnt=k=>all.filter(n=>m(n,k)).length;
  const ncrs=all.filter(n=>(F.st==='all'||m(n,F.st))&&lfHit(q,[n.id,n.poId,n.checkpointLabel,n.desc]));
  const rows = ncrs.map(n=>`<tr onclick="showNCRDetail('${esc(n.id)}')">
        <td><strong>${esc(n.id)}</strong></td>
        <td data-label="PO">${esc(n.poId)}</td>
        <td data-label="Tiêu chí">${esc(n.checkpointLabel)}</td>
        <td data-label="Mức độ">${sevBadge(n.severity)}</td>
        <td data-label="Mô tả" class="rt-full" style="max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(n.desc)}</td>
        <td data-label="Trạng thái">${ncrBadge(n.status)}</td>
        <td data-label="Ngày tạo">${timeAgo(n.createdAt)}</td>
        <td class="rt-act"><button class="btn btn-outline btn-sm">Xem chi tiết</button></td>
      </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:20px">${all.length?'Không có NCR khớp bộ lọc':'Chưa có vấn đề nào — NCR tạo từ dòng lỗi trong phiếu kiểm sẽ hiện ở đây'}</td></tr>`;
  setPage('Vấn đề / NCR', `
    ${all.length?listFilterBar('ncr',chips,all.length,cnt,'Tìm mã NCR, PO, mô tả…'):''}
    <div class="tbl-wrap">
      <table id="ncr-table" class="rt">
        <thead><tr><th>Mã NCR</th><th>PO</th><th>Tiêu chí</th><th>Mức độ</th><th>Mô tả</th><th>Trạng thái</th><th>Ngày tạo</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `);
}
window.setNCRFilter = function(el, f){ setListFilter('ncr', f); }; // tên cũ


function showNCRDetail(id){
  const n = DB.ncrs.find(x=>x.id===id);
  if(!n) return;
  const statOpts = ['open','in-progress','closed'].map(s=>`<option value="${s}" ${n.status===s?'selected':''}>${{open:'Đang mở','in-progress':'Đang xử lý',closed:'Đã đóng'}[s]}</option>`).join('');
  const dispOpts = [['','Chưa quyết định'],['rework','Rework'],['repair','Repair'],['return','Trả hàng'],['scrap','Hủy'],['use-as-is','Dùng nguyên trạng']].map(([v,l])=>`<option value="${v}" ${(n.disposition||'')=== v?'selected':''}>${l}</option>`).join('');
  const capa = n.capaId ? DB.capas.find(c=>c.id===n.capaId) : null;
  openPanel(`NCR: ${n.id}`, `
    <div style="margin-bottom:16px">${sevBadge(n.severity)} ${ncrBadge(n.status)}</div>
    <div class="info-row"><span class="info-label">PO</span><span class="info-value">${esc(n.poId)}</span></div>
    <div class="info-row"><span class="info-label">Phiếu KT</span><span class="info-value">${esc(n.inspId)}</span></div>
    <div class="info-row"><span class="info-label">Tiêu chí</span><span class="info-value">${esc(n.checkpointLabel)}</span></div>
    <div class="info-row"><span class="info-label">Ngày tạo</span><span class="info-value">${fmtDate(n.createdAt)}</span></div>
    ${n.closedAt?`<div class="info-row"><span class="info-label">Ngày đóng</span><span class="info-value">${fmtDate(n.closedAt)}</span></div>`:''}
    <div style="margin:16px 0"><div class="form-label">Mô tả vấn đề</div>
    <div style="font-size:13px;padding:10px;background:var(--bg);border-radius:7px;margin-top:6px">${esc(n.desc)}</div></div>
    ${canManageNCR()?`<div class="form-group">
      <label class="form-label">Phán quyết / Disposition</label>
      <select class="form-select" id="ncr-disp-sel">${dispOpts}</select>
    </div>
    <div class="form-group">
      <label class="form-label">Cập nhật trạng thái</label>
      <div style="display:flex;gap:8px">
        <select class="form-select" id="ncr-status-sel">${statOpts}</select>
        <button class="btn btn-primary" onclick="updateNCRStatus('${id}')">Cập nhật</button>
      </div>
    </div>`:`<div class="info-row"><span class="info-label">Phán quyết</span><span class="info-value">${esc(n.disposition||'—')}</span></div>
    <div style="font-size:12px;color:var(--muted);margin:6px 0 2px">🔒 Chỉ Lead/Admin được cập nhật trạng thái &amp; phán quyết NCR.</div>`}
    ${capa ? `<div class="card" style="background:var(--bg);margin-top:4px">
      <div style="font-weight:600;font-size:13px;margin-bottom:8px">CAPA liên kết: ${esc(capa.id)}</div>
      <div style="font-size:12px;color:var(--muted)">Khắc phục: ${esc(capa.corrective)}</div>
      <div style="font-size:12px;color:var(--muted);margin-top:4px">Phòng ngừa: ${esc(capa.preventive)}</div>
      <span class="badge ${capa.status==='closed'?'approved':'pending'}" style="margin-top:8px">${capa.status==='closed'?'Đã đóng':'Đang mở'}</span>
    </div>` : (canManageNCR()?`<button class="btn btn-outline btn-sm" onclick="openCreateCAPAModal('${id}')">+ Tạo CAPA</button>`:'')}
  `);
}

function updateNCRStatus(id){
  if(!canManageNCR()){ toast('Bạn không có quyền cập nhật NCR','error'); return; }
  const n = DB.ncrs.find(x=>x.id===id);
  if(!n) return;
  const newStatus = document.getElementById('ncr-status-sel').value;
  const disp = document.getElementById('ncr-disp-sel').value;
  n.status = newStatus;
  n.disposition = disp;
  if(newStatus==='closed') n.closedAt = new Date().toISOString();
  saveDB(); closePanel(); toast('Đã cập nhật NCR','success'); renderSidebar();
  if(CURRENT_PAGE==='ncr') renderNCR();
  else if(CURRENT_PAGE==='dashboard') renderDashboard();
}

// ── STAFF (lưới thẻ, dùng chung Lead/Admin) ──
let STAFF_SORT={k:'load',dir:-1};
let STAFF_F={g:'all',q:'',busy:false};
window.setStaffF=(k,v)=>{STAFF_F[k]=v;STAFF_F._f=k==='q';renderStaff();};
window.sortStaff=k=>{STAFF_SORT=STAFF_SORT.k===k?{k,dir:-STAFF_SORT.dir}:{k,dir:k==='name'?1:-1};renderStaff();};
function renderStaff(){
  const now=new Date();
  const rows=USERS.filter(u=>u.role==='qc'||u.role==='lead').map(u=>{
    const mine=DB.inspections.filter(i=>i.assignedTo===u.id);
    const active=mine.filter(i=>['pending','draft'].includes(i.status));
    const overdue=active.filter(i=>new Date(i.dueDate)<now).length;
    const submitted=mine.filter(i=>i.status==='submitted').length;
    const doneL=mine.filter(i=>i.status==='approved');
    const rejected=mine.filter(i=>i.status==='rejected').length;
    const dated=doneL.filter(i=>i.approvedAt&&i.dueDate); // chưa đủ dữ liệu → '—' (xám), không bôi đỏ 0%
    const onTime=dated.length?Math.round(dated.filter(i=>String(i.approvedAt).slice(0,10)<=String(i.dueDate).slice(0,10)).length/dated.length*100):-1;
    return {u,name:u.name,active:active.length,overdue,submitted,done:doneL.length,rejected,onTime,load:overdue*100+active.length*10+submitted,total:mine.length};
  });
  const idle=rows.filter(r=>r.u.role==='lead'&&!r.total);
  const list=rows.filter(r=>!idle.includes(r));
  const {k,dir}=STAFF_SORT;
  list.sort((a,b)=>k==='name'?a.name.localeCompare(b.name,'vi')*dir:((a[k]-b[k])*dir||b.load-a.load||a.name.localeCompare(b.name,'vi')));
  const th=(key,l,cls='')=>`<th class="${cls}" style="cursor:pointer;user-select:none;white-space:nowrap" onclick="sortStaff('${key}')">${l}${k===key?(dir<0?' ↓':' ↑'):''}</th>`;
  const num=(lbl,v,c)=>`<td class="st-n" data-label="${lbl}"><span class="${v?'':'st-z'}" style="${v&&c?`color:${c};font-weight:600`:''}">${v}</span></td>`;
  const ot=r=>{if(r.onTime<0)return `<span style="color:var(--muted)">—</span>`;const c=r.onTime<70?'var(--fail)':r.onTime<90?'var(--warn)':'var(--pass)';
    return `<span class="st-ot"><span class="progress-bar"><span class="progress-fill" style="width:${esc(r.onTime)}%;background:${c}"></span></span><b style="color:${c}">${esc(r.onTime)}%</b></span>`;};
  const rowHtml=r=>{const u=r.u;const org=u.org&&!/outsourc|qc lead/i.test(u.org)&&u.org!==roleLabel(u.role)?` · ${esc(u.org)}`:'';
    return `<tr data-uid="${esc(u.id)}">
      <td><span style="display:flex;align-items:center;gap:10px;min-width:0">${avatarHtml(u.id,32)}<span style="min-width:0"><span style="display:block;font-weight:600">${esc(u.name)}</span><span style="display:block;font-size:12px;color:var(--muted);font-weight:400">${roleLabel(u.role)}${org}${/outsourc/i.test(u.org||'')?'<span class="badge st-tag-out">Outsource</span>':''}</span></span></span></td>
      ${num('Đang làm',r.active)}${num('Quá hạn',r.overdue,'var(--fail)')}${num('Chờ duyệt',r.submitted,'var(--warn)')}${num('Đã duyệt',r.done,'var(--pass)')}${num('Trả lại',r.rejected,'var(--fail)')}
      <td class="st-otc" data-label="Đúng hạn">${ot(r)}</td></tr>`;};
  const isOut=r=>/outsourc/i.test(r.u.org||'');
  const nrm=x=>x.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
  const nIn=list.filter(r=>!isOut(r)).length,nOut=list.length-nIn;
  const shown=list.filter(r=>(STAFF_F.g==='all'||(STAFF_F.g==='out')===isOut(r))&&(!STAFF_F.q||nrm(r.name).includes(nrm(STAFF_F.q)))&&(!STAFF_F.busy||r.active||r.overdue||r.submitted));
  const chip=(g,l,n)=>`<button class="chip ${STAFF_F.g===g?'active':''}" onclick="setStaffF('g','${g}')">${l}<span style="opacity:.6;margin-left:6px">${n}</span></button>`;
  const filt=`<div class="st-filter">
    <input class="form-input" id="st-q" placeholder="Tìm nhân viên…" value="${esc(STAFF_F.q)}" oninput="setStaffF('q',this.value)">
    <div class="st-chips">${chip('all','Tất cả',list.length)}${chip('in','Nội bộ',nIn)}${chip('out','Outsourcing',nOut)}</div>
    <label class="st-busy"><input type="checkbox" ${STAFF_F.busy?'checked':''} onchange="setStaffF('busy',this.checked)"> Đang có việc</label></div>`;
  const head=`<thead><tr>${th('name','Nhân viên')}${th('active','Đang làm','st-h')}${th('overdue','Quá hạn','st-h')}${th('submitted','Chờ duyệt','st-h')}${th('done','Đã duyệt','st-h')}${th('rejected','Trả lại','st-h')}${th('onTime','Đúng hạn')}</tr></thead>`;
  const tbl=shown.length?`<div class="tbl-wrap"><table class="rt staff-tbl">${head}<tbody>${shown.map(rowHtml).join('')}</tbody></table></div>`:`<div class="card" style="padding:24px;text-align:center;color:var(--muted);font-size:13px">Không có nhân viên phù hợp.</div>`;
  const foot=idle.length&&STAFF_F.g!=='out'?`<div class="st-idle">Lead QC: ${idle.map(r=>`<span>${esc(r.name)}</span>`).join(' · ')}</div>`:'';
  const isAdm=ME.role==='admin';
  const accHint=isAdm?'':`<div class="decide-note" style="margin:0 0 12px">Tài khoản nhân sự do Admin tạo trong Cài đặt.</div>`;
  setPage('Nhân sự QC',accHint+filt+tbl+foot,isAdm?`<button class="btn btn-primary" id="st-add-acc">+ Thêm tài khoản</button>`:'');
  const addB=document.getElementById('st-add-acc');if(addB)addB.addEventListener('click',window.openAddAccount);
  const q=document.getElementById('st-q');if(q&&STAFF_F.q&&STAFF_F._f){q.focus();q.setSelectionRange(q.value.length,q.value.length);}
}

// ── REPORTS ──
function renderReports(){
  // Top defects from real entries: failed checklist items + defect rows in the form documents (visible inspections only).
  const dm=new Map();
  const addD=(name)=>{name=String(name||'').replace(/\s+/g,' ').trim();if(!name)return;const k=name.toLowerCase();const e=dm.get(k)||{label:name,count:0};e.count++;dm.set(k,e);};
  visInspections().forEach(ins=>{
    (ins.checklistItems||[]).forEach(it=>{if(it.result==='fail')addD(it.label);});
    ((ins.doc&&ins.doc.defects)||[]).forEach(d=>addD(d&&(d.d||d.t)));
  });
  const defects=[...dm.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)).slice(0,5);
  const max = defects.length?defects[0].count:1;
  const bars = defects.map(d=>`
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
      <div style="width:120px;font-size:12px;text-align:right;color:var(--muted)">${esc(d.label)}</div>
      <div style="flex:1;background:var(--border);border-radius:4px;height:20px;overflow:hidden">
        <div style="width:${d.count/max*100}%;background:var(--accent);height:100%;border-radius:4px;display:flex;align-items:center;padding:0 6px">
          <span style="font-size:11px;font-weight:700;color:#fff">${esc(d.count)}</span>
        </div>
      </div>
    </div>`).join('');

  // Loại có dữ liệu lên trước; loại chưa có phiếu hiện mờ với "—" thay vì dãy 0%.
  const byType = Object.keys(TYPES).sort((a,b)=>DB.inspections.filter(i=>i.type===b).length-DB.inspections.filter(i=>i.type===a).length).map(k=>{
    const insps = DB.inspections.filter(i=>i.type===k);
    if(!insps.length) return `<tr class="rep-empty"><td>${typeChip(k)}</td><td data-label="Tổng phiếu" class="num">—</td><td data-label="Đã duyệt" class="num">—</td><td data-label="Tỷ lệ" class="num">Chưa có phiếu</td></tr>`;
    const approved = insps.filter(i=>i.status==='approved').length;
    return `<tr>
      <td>${typeChip(k)}</td>
      <td data-label="Tổng phiếu" class="num">${esc(insps.length)}</td>
      <td data-label="Đã duyệt" class="num">${approved}</td>
      <td data-label="Tỷ lệ" class="num">${insps.length?Math.round(approved/insps.length*100):0}%</td>
    </tr>`;
  }).join('');

  setPage('Báo cáo',`
    <div class="filter-bar">
      <span class="chip active">Tháng này</span>
      <span class="chip">Tuần này</span>
      <span class="chip">Quý này</span>
    </div>
    <div class="kpi-row">
      ${kpi('teal','Tổng phiếu',esc(DB.inspections.length))}
      ${kpi('green','Đã duyệt',esc(DB.inspections.filter(i=>i.status==='approved').length))}
      ${kpi('red','Vấn đề mở',esc(DB.ncrs.filter(n=>n.status==='open').length))}
      ${kpi('orange','Trả lại',esc(DB.inspections.filter(i=>i.status==='rejected').length))}
    </div>
    <div class="chart-wrap">
      <div class="chart-title">Top 5 lỗi phổ biến</div>
      ${bars||'<div style="padding:14px 0;color:var(--muted);font-size:13px">Chưa có lỗi nào được ghi nhận trong các phiếu kiểm tra.</div>'}
    </div>
    <div class="tbl-wrap">
      <table class="rt rep-type"><thead><tr><th>Loại phiếu</th><th style="text-align:right">Tổng phiếu</th><th style="text-align:right">Đã duyệt</th><th style="text-align:right">Tỷ lệ</th></tr></thead>
      <tbody>${byType}</tbody></table>
    </div>
  `);
}

// ── QC: WORK ──
function renderWork(){
  const mine = DB.inspections.filter(i=>i.assignedTo===ME.id && ['pending','draft','rejected'].includes(i.status));
  if(!mine.length){
    setPage('Việc của tôi','<div class="empty-state"><div class="es-icon">🎉</div><p>Không có việc nào đang chờ</p></div>');
    return;
  }
  const cards = mine.map(ins=>{
    const po=getPO(ins.poId);
    const dl=daysLeft(ins.dueDate);
    const overdue=dl<0;
    const pc=passCount(ins.checklistItems);
    return `<div class="card" style="display:flex;align-items:center;gap:14px">
      ${typeChip(ins.type)}
      <div style="flex:1">
        <div style="font-weight:600">${esc(ins.poId)} · ${esc(po.product)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:2px">Nhà máy: ${esc(po.factory)}</div>
        <div style="font-size:12px;margin-top:4px">
          ${overdue?`<span style="color:var(--fail);font-weight:600">⚠ Quá hạn ${Math.abs(dl)} ngày</span>`:
          `<span style="color:var(--muted)">Hạn: ${fmtDate(ins.dueDate)} · ${dLeft(dl)}</span>`}
        </div>
        ${ins.status==='draft'&&ins.checklistItems?`<div class="progress-bar" style="margin-top:6px"><div class="progress-fill" style="width:${pc.pass/pc.total*100}%"></div></div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px">${esc(pc.pass)}/${esc(pc.total)} đã đánh giá</div>`:''}
      </div>
      <button class="btn btn-primary" onclick="event.stopPropagation();startInspection('${esc(ins.id)}')">${ins.status==='draft'?'Tiếp tục →':'Bắt đầu →'}</button>
    </div>`;
  }).join('');
  setPage('Việc của tôi', cards);
}

// ── INSPECTION FORM ──
function startInspection(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(!ins) return;
  if(!ins.checklistItems){ ins.checklistItems=initItems(ins.type); ins.status='draft'; saveDB(); }
  CURRENT_INSP = id;
  renderInspForm(id);
}

function renderInspForm(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(!ins) return;
  const po=getPO(ins.poId);
  const answered = ins.checklistItems.filter(i=>i.result!==null).length;
  const total = ins.checklistItems.length;
  const pct = total?Math.round(answered/total*100):0;

  document.getElementById('page-title').textContent = `${TYPES[ins.type]?.name||ins.type} · ${ins.poId}`;document.getElementById('page-sub').textContent=getPO(ins.poId).product||'';
  document.getElementById('header-actions').innerHTML = `<span style="font-size:13px;color:var(--muted)"><strong style="color:var(--text)">${answered}/${total}</strong> đã đánh giá</span>`;

  const items = ins.checklistItems.map((item,idx)=>`
    <div class="check-card ${resCls(item.result)?resCls(item.result)+'-state':''} ${item.result==='pass'||item.result==='na'?'cc-done':''}" id="cc-${idx}" onclick="ccReopen(this)">
      <div class="check-label">${idx+1}. ${esc(item.label)}<span class="cc-sum">${item.value?esc(String(item.value))+' · ':''}<b class="${esc(item.result)}">${item.result==='pass'?'✓ Đạt':item.result==='na'?'N/A':''}</b></span></div>
      ${item.spec?`<div style="font-size:11px;color:var(--muted);margin-bottom:8px;line-height:1.4">📐 ${esc(item.spec)}</div>`:''}
      ${item.type==='number'?`<div style="margin-bottom:8px;display:flex;align-items:center;gap:8px">
        <input class="form-input" style="width:140px;padding:5px 8px;font-size:13px" type="text" placeholder="Giá trị đo..." value="${esc(item.value||'')}" oninput="setItemValue('${id}',${idx},this.value)">
        <span class="${item.spec?'m-dup':''}" style="font-size:12px;color:var(--muted)">Tiêu chuẩn: ${esc(item.spec||'—')}</span>
      </div>`:''}
      <div class="check-btns">
        <button class="check-btn pass-btn ${item.result==='pass'?'active':''}" onclick="setResult('${id}',${idx},'pass')">ĐẠT</button>
        <button class="check-btn fail-btn ${item.result==='fail'?'active':''}" onclick="setResult('${id}',${idx},'fail')">KHÔNG ĐẠT</button>
        <button class="check-btn na-btn ${item.result==='na'?'active':''}" onclick="setResult('${id}',${idx},'na')">N/A</button>
      </div>
      <div class="fail-panel ${item.result==='fail'?'show':''}" id="fp-${idx}">
        <div style="font-size:12px;font-weight:600;margin-bottom:6px;color:var(--fail)">Phân loại vấn đề</div>
        <div class="sev-btns" id="sev-${idx}">
          ${['critical','major','minor'].map(s=>`<button class="sev-btn ${item.severity===s?'active '+s:''}" onclick="setSev('${id}',${idx},'${s}')">${{critical:'Nghiêm trọng',major:'Lớn',minor:'Nhỏ'}[s]}</button>`).join('')}
        </div>
        <input class="check-note" placeholder="Mô tả lỗi..." value="${esc(item.failDesc||'')}" oninput="setFailDesc('${id}',${idx},this.value)">
        <button class="btn btn-warn btn-sm" style="margin-top:8px" onclick="createNCRFromItem('${id}',${idx})">+ Tạo vấn đề (NCR)</button>
      </div>
      <input class="check-note" placeholder="💬 Ghi chú..." value="${esc(item.note||'')}" oninput="setNote('${id}',${idx},this.value)" style="margin-top:8px">
    </div>`).join('');

  document.getElementById('page-content').innerHTML = `
    <div style="max-width:720px;padding-bottom:80px">${items}</div>
    <div class="insp-footer">
      <div>
        <div class="insp-progress"><strong>${answered}/${total}</strong> đã đánh giá · ${pct}% hoàn thành</div>
        <div class="progress-bar" style="width:200px;margin-top:4px"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-outline" onclick="saveDraft('${id}')">Lưu nháp</button>
        <button class="btn btn-primary" onclick="submitInsp('${id}')">Nộp phiếu →</button>
      </div>
    </div>`;
}

window.setResult = function(id,idx,result){
  const ins = DB.inspections.find(i=>i.id===id); if(!ins||!ins.checklistItems||!ins.checklistItems[idx]) return; // record gone (reassigned/deleted by sync)
  ins.checklistItems[idx].result = result;
  if(result!=='fail') ins.checklistItems[idx].severity=null;
  renderInspForm(id);
};
window.setSev = function(id,idx,sev){
  const ins = DB.inspections.find(i=>i.id===id); if(!ins||!ins.checklistItems||!ins.checklistItems[idx]) return; // record gone (reassigned/deleted by sync)
  ins.checklistItems[idx].severity = sev;
  renderInspForm(id);
};
window.setNote = function(id,idx,val){
  const ins = DB.inspections.find(i=>i.id===id); if(!ins||!ins.checklistItems||!ins.checklistItems[idx]) return; // record gone (reassigned/deleted by sync)
  ins.checklistItems[idx].note = val;
};
window.setFailDesc = function(id,idx,val){
  const ins = DB.inspections.find(i=>i.id===id); if(!ins||!ins.checklistItems||!ins.checklistItems[idx]) return; // record gone (reassigned/deleted by sync)
  ins.checklistItems[idx].failDesc = val;
};
window.setItemValue = function(id,idx,val){
  const ins = DB.inspections.find(i=>i.id===id); if(!ins||!ins.checklistItems||!ins.checklistItems[idx]) return; // record gone (reassigned/deleted by sync)
  ins.checklistItems[idx].value = val;
};
window.createNCRFromItem = function(id,idx){
  const ins = DB.inspections.find(i=>i.id===id);
  const item = ins.checklistItems[idx];
  const ncrId = window.__vhg.newId('NCR');
  DB.ncrs.push({id:ncrId,inspId:id,poId:ins.poId,checkpointLabel:item.label,
    severity:item.severity||'major',desc:item.failDesc||item.label,
    status:'open',createdAt:new Date().toISOString(),createdBy:ME.id,closedAt:null});
  saveDB(); toast(`Đã tạo ${ncrId}`,'success'); renderSidebar();
};

function saveDraft(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(ins) ins.status='draft';
  saveDB(); toast('Đã lưu nháp','success');
}

function submitInsp(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(!ins) return;
  const unanswered = ins.checklistItems.filter(i=>!i.result).length;
  if(unanswered>0){
    openModal(`<div class="modal-title">Chưa hoàn thành</div>
      <div style="color:var(--muted);font-size:13px;margin:12px 0">Còn <strong>${unanswered}</strong> tiêu chí chưa đánh giá. Muốn nộp khi chưa đủ, hãy ghi lý do để Lead xem xét.</div>
      <div class="form-group"><label class="form-label" for="inc-reason">Lý do nộp khi chưa đủ *</label>
        <textarea class="form-textarea" id="inc-reason" rows="2" placeholder="VD: xưởng chưa có hàng mẫu cho mục 5, sẽ bổ sung khi có"></textarea></div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="jumpToMissing('${esc(id)}')">Điền tiếp</button>
        <button class="btn btn-primary" onclick="submitIncomplete('${esc(id)}')">Nộp kèm lý do</button>
      </div>`);
    return;
  }
  doSubmitInsp(id);
}

// BUG-17: nộp khi thiếu tiêu chí phải có lý do (ghi vào lịch sử phiếu cho Lead xem).
let INC_REASON='';
function submitIncomplete(id){
  const r=(document.getElementById('inc-reason')?.value||'').trim();
  if(r.length<5){ toast('Nhập lý do (ít nhất 5 ký tự)','error'); document.getElementById('inc-reason')?.focus(); return; }
  INC_REASON='Nộp khi chưa đủ tiêu chí: '+r.slice(0,500);
  try{ doSubmitInsp(id); } finally { INC_REASON=''; }
}
function doSubmitInsp(id){
  const ins = DB.inspections.find(i=>i.id===id);
  if(ins){ ins.status='submitted'; ins.submittedAt=new Date().toISOString(); saveDB(); }
  closeModal(); CURRENT_INSP=null; toast('Đã nộp phiếu kiểm tra ✓','success');
  navigate('work');
}

// ── QC: INSPECTIONS LIST ──
function insCreated(ins){
  if(ins.createdAt) return ins.createdAt;
  const h=(ins.history||[]).find(x=>x.at); if(h) return h.at;
  if(ins.dueDate){ const d=new Date(ins.dueDate); d.setDate(d.getDate()-3); return d.toISOString(); }
  return ins.submittedAt||null;
}
function fmtDT(iso){ if(!iso) return '—'; const d=new Date(iso); return d.toLocaleDateString('vi-VN')+' '+d.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}); }
const INSP_F = {tab:'all',q:'',type:'',field:'created',preset:'',from:'',to:'',sort:'created-desc'};
function renderInspections(){
  const mine = DB.inspections.filter(i=>i.assignedTo===ME.id);
  const F = INSP_F;
  const tabs=['all','draft','submitted','approved','rejected'];
  const tabLabels={all:'Tất cả',draft:'Đang làm',submitted:'Đã nộp',approved:'Đã duyệt',rejected:'Bị trả lại'};
  const inTab=(i,t)=>t==='all'||i.status===t||(t==='draft'&&i.status==='pending');
  const dayStart=d=>{const x=(typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d))?new Date(d+'T00:00'):new Date(d);x.setHours(0,0,0,0);return x;}; // 'YYYY-MM-DD' = local day, not UTC
  function drawTab(tab){
    if(tab) F.tab=tab;
    const today=dayStart(new Date());
    let from=F.from?dayStart(F.from):null, to=F.to?new Date(dayStart(F.to).getTime()+86399999):null;
    if(F.preset==='today'){from=today;to=new Date(today.getTime()+86399999);}
    if(F.preset==='7d'){ if(F.field==='due'){from=today;to=new Date(today.getTime()+7*86400000);} else {from=new Date(today.getTime()-6*86400000);to=new Date(today.getTime()+86399999);} }
    if(F.preset==='month'){from=new Date(today.getFullYear(),today.getMonth(),1);to=new Date(today.getFullYear(),today.getMonth()+1,0,23,59,59);}
    const dateOf=i=>{const v=F.field==='due'?i.dueDate:insCreated(i);return v?(/^\d{4}-\d{2}-\d{2}$/.test(v)?new Date(v+'T00:00'):new Date(v)):null;};
    const q=F.q.trim().toLowerCase();
    let insps = mine.filter(i=>inTab(i,F.tab))
      .filter(i=>!F.type||i.type===F.type)
      .filter(i=>!q||[i.id,i.poId,typeChipText(i.type)].join(' ').toLowerCase().includes(q))
      .filter(i=>{ if(F.preset==='overdue') return i.dueDate&&new Date(i.dueDate)<today&&!['submitted','approved'].includes(i.status);
        if(!from&&!to) return true; const d=dateOf(i); if(!d) return false; return (!from||d>=from)&&(!to||d<=to); });
    const [sk,sd]=F.sort.split('-');
    insps.sort((a,b)=>{const va=new Date((sk==='due'?a.dueDate:insCreated(a))||0),vb=new Date((sk==='due'?b.dueDate:insCreated(b))||0);return sd==='asc'?va-vb:vb-va;});
    const rows = insps.map(ins=>{
      const pc=passCount(ins.checklistItems);
      const od=ins.dueDate&&new Date(ins.dueDate)<today&&!['submitted','approved'].includes(ins.status);
      const act=['pending','draft','rejected'].includes(ins.status)?`startInspection('${esc(ins.id)}')`:`showInspDetail('${esc(ins.id)}')`;
      return `<tr onclick="${act}" style="cursor:pointer">
        <td>${typeAv(ins.type)}<strong>${esc(ins.id)}</strong></td>
        <td data-label="Loại">${typeChip(ins.type)}</td>
        <td data-label="PO">${esc(ins.poId)}</td>
        <td data-label="Tạo lúc" class="m-hide" style="white-space:nowrap">${fmtDT(insCreated(ins))}</td>
        <td data-label="Hạn" style="white-space:nowrap;${od?'color:var(--fail);font-weight:600':''}">${fmtDate(ins.dueDate)}${od?' · Quá hạn':''}</td>
        <td data-label="Đạt" class="${ins.checklistItems?'':'m-hide'}">${ins.checklistItems?`${esc(pc.pass)}/${esc(pc.total)} đạt`:'—'}</td>
        <td data-label="Trạng thái">${statusBadge(ins.status)}</td>
        <td class="rt-act">${ins.status==='pending'||ins.status==='draft'?`<button class="btn btn-primary btn-sm" onclick="event.stopPropagation();startInspection('${esc(ins.id)}')">${ins.status==='draft'?'Tiếp tục':'Bắt đầu'}</button>`:ins.status==='rejected'?`<button class="btn btn-primary btn-sm" onclick="event.stopPropagation();startInspection('${esc(ins.id)}')">Sửa lại</button>`:`<button class="btn btn-outline btn-sm" onclick="event.stopPropagation();showInspDetail('${esc(ins.id)}')">Xem</button>`}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:20px">Không có phiếu phù hợp bộ lọc</td></tr>`;

    document.getElementById('insp-tabs').innerHTML = tabs.map(t=>
      `<div class="tab ${t===F.tab?'active':''}" onclick="switchInspTab('${t}')">${tabLabels[t]} <span style="color:var(--muted);font-weight:400">${mine.filter(i=>inTab(i,t)).length}</span></div>`).join('');
    document.querySelector('#insp-table tbody').innerHTML = rows;
    document.getElementById('if-count').textContent = `${insps.length} phiếu`;
    {const n=(F.type?1:0)+(F.preset?1:0)+(F.sort!=='created-desc'?1:0),b=document.getElementById('if-n');if(b){b.textContent=n||'';b.style.display=n?'':'none';}}
    document.querySelectorAll('#if-presets .chip').forEach(c=>c.classList.toggle('active',c.dataset.p===F.preset));
  }
  window.switchInspTab = drawTab;
  window.setInspF = (k,v)=>{ F[k]=v; if(k==='from'||k==='to') F.preset=''; if(k==='preset'){F.from='';F.to='';} drawTab(); };
  window.resetInspF = ()=>{ Object.assign(F,{q:'',type:'',field:'created',preset:'',from:'',to:'',sort:'created-desc'}); renderInspections(); };

  const typeOpts = Object.keys(TYPES).map(k=>`<option value="${k}" ${F.type===k?'selected':''}>${TYPES[k].name}</option>`).join('');
  const ctl = 'class="form-select" style="width:auto;min-width:0;padding:7px 10px;font-size:13px"';
  const presets=[['','Mọi lúc'],['today','Hôm nay'],['7d','7 ngày'],['month','Tháng này'],['overdue','Quá hạn']];
  setPage('Phiếu kiểm tra',`
    <div class="tabs" id="insp-tabs"></div>
    <div class="card insp-filter" style="padding:12px 14px;margin-bottom:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center">
      <input class="form-input if-q" style="width:200px;padding:7px 10px;font-size:13px" placeholder="Tìm mã phiếu, PO…" value="${esc(F.q)}" oninput="setInspF('q',this.value)">
      <button class="if-tog" type="button" aria-label="Bộ lọc" onclick="toggleClosest(this,'.insp-filter','open')"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg><b id="if-n"></b></button>
      <select ${ctl} onchange="setInspF('type',this.value)"><option value="">Tất cả loại phiếu</option>${typeOpts}</select>
      <span id="if-presets" style="display:flex;gap:6px;flex-wrap:wrap">${presets.map(([p,l])=>`<button class="chip" data-p="${p}" onclick="setInspF('preset','${p}')">${l}</button>`).join('')}</span>
      <select ${ctl} onchange="setInspF('sort',this.value)">
        <option value="created-desc" ${F.sort==='created-desc'?'selected':''}>Mới tạo trước</option>
        <option value="created-asc" ${F.sort==='created-asc'?'selected':''}>Cũ nhất trước</option>
        <option value="due-asc" ${F.sort==='due-asc'?'selected':''}>Hạn gần nhất</option>
        <option value="due-desc" ${F.sort==='due-desc'?'selected':''}>Hạn xa nhất</option></select>
      <span class="if-foot" style="margin-left:auto;display:flex;gap:10px;align-items:center"><span id="if-count" style="color:var(--muted);font-size:13px"></span>
      <button class="btn btn-outline btn-sm" onclick="resetInspF()">Xoá lọc</button></span>
    </div>
    <div class="tbl-wrap"><table id="insp-table" class="rt">
      <thead><tr><th>Mã phiếu</th><th>Loại</th><th>PO</th><th>Thời gian tạo</th><th>Hạn</th><th>Đạt</th><th>Trạng thái</th><th></th></tr></thead>
      <tbody></tbody></table></div>`);
  drawTab();
}

// ── MERCHANDISER ──
function renderPOProgress(){
  const cards = visPOs().map(po=>{
    const insps = DB.inspections.filter(i=>i.poId===po.id&&i.status==='approved');
    const allItems = insps.flatMap(i=>i.checklistItems||[]);
    const pct = allItems.length?Math.round(allItems.filter(i=>i.result==='pass').length/allItems.length*100):0;
    const dl = daysLeft(po.etd);
    const hasNCR = DB.ncrs.some(n=>n.poId===po.id&&n.status==='open');
    const qcStatus = hasNCR?'Có vấn đề':insps.length>2?'Đã duyệt':DB.inspections.some(i=>i.poId===po.id&&i.status==='submitted')?'Chờ duyệt':'Đang kiểm';
    const qcColor = hasNCR?'var(--fail)':qcStatus==='Đã duyệt'?'var(--pass)':qcStatus==='Chờ duyệt'?'var(--warn)':'var(--accent)';
    return `<div class="card">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px">
        <div>
          <div style="font-weight:700;font-size:15px">${esc(po.id)}</div>
          <div style="font-size:13px;color:var(--muted)">${esc(po.product)} · ${esc(po.factory)}</div>
          <div style="font-size:12px;color:var(--muted)">Người mua: ${esc(po.buyer)}</div>
        </div>
        <span class="badge" style="background:${qcColor}1a;color:${qcColor}">${qcStatus}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:4px">
        <span>Tiến độ kiểm tra</span><span style="font-weight:700;color:var(--text)">${pct}%</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:${pct>=80?'var(--pass)':pct>=50?'var(--warn)':'var(--accent)'}"></div></div>
      <div style="font-size:12px;margin-top:8px;color:${dl<7?'var(--fail)':dl<14?'var(--warn)':'var(--muted)'}">
        ETD: ${fmtDate(po.etd)} · ${dl>=0?`${dLeft(dl)}`:`quá hạn ${Math.abs(dl)} ngày`}
      </div>
    </div>`;
  }).join('');
  setPage('Tiến độ PO', `<div style="max-width:600px">${cards}</div>`);
}

function renderPhotos(){
  const approved = visInspections().filter(i=>i.status==='approved');
  const tiles = approved.flatMap(ins=>{
    const colors = ['#dbeafe','#dcfce7','#fef3c7','#ede9fe','#fce7f3'];
    return [0,1].map((j,k)=>`<div class="photo-tile" style="background:${colors[(approved.indexOf(ins)+k)%colors.length]}">
      📷<br>${esc(TYPES[ins.type]?.name||ins.type)}<br>${esc(ins.poId)}<br>${fmtDate(ins.approvedAt)}</div>`);
  }).join('');
  setPage('Hình ảnh QC', `<div class="photo-grid">${tiles}</div>`);
}

// ── ADMIN ──
const CAT_NOTE={
  types:'<div class="decide-note" style="margin:0 0 12px">Loại kiểm tra gắn với mẫu biểu mẫu trong phần mềm; thêm loại mới cần đội phát triển.</div>',
  factory:'<div class="decide-note" style="margin:0 0 12px">Nhà máy lấy từ PO đồng bộ từ Base Service; thêm mới bằng cách tạo PO bên Base.</div>',
  buyer:'<div class="decide-note" style="margin:0 0 12px">Người mua lấy từ PO đồng bộ từ Base Service; thêm mới bằng cách tạo PO bên Base.</div>'
};
function renderCatalog(){
  let tab='types';
  const typeRows = Object.entries(TYPES).map(([k,v])=>{
    const tpl = TEMPLATES[TYPE_TEMPLATE[k]||k]||[];
    return `<tr>
      <td>${typeChip(k)}</td><td>${esc(v.name)}</td>
      <td>${TYPE_TEMPLATE[k]||k}</td>
      <td>${esc(tpl.length)}</td>
      <td style="color:var(--muted);font-size:12px">${tpl.map(t=>t[1]).join(', ').substring(0,70)}...</td>
    </tr>`;
  }).join('');

  const noteTypes=CAT_NOTE.types;
  setPage('Danh mục',`
    <div class="tabs" id="cat-tabs">
      <div class="tab active" onclick="setCatTab(this,'types')">Loại kiểm tra</div>
      <div class="tab" onclick="setCatTab(this,'factory')">Nhà máy</div>
      <div class="tab" onclick="setCatTab(this,'buyer')">Người mua</div>
    </div>
    <div id="cat-body">${noteTypes}
      <div class="tbl-wrap"><table>
        <thead><tr><th>Mã</th><th>Tên</th><th>Template</th><th>Số tiêu chí</th><th>Tiêu chí</th></tr></thead>
        <tbody>${typeRows}</tbody></table></div>
    </div>`);
  window.setCatTab = function(el, t){
    document.querySelectorAll('#cat-tabs .tab').forEach(x=>x.classList.remove('active'));
    el.classList.add('active');
    const factories = [...new Set(POS.map(p=>p.factory))];
    const buyers = [...new Set(POS.map(p=>p.buyer))];
    if(t==='types') document.getElementById('cat-body').innerHTML=CAT_NOTE.types+`<div class="tbl-wrap"><table><thead><tr><th>Mã</th><th>Tên</th><th>Template</th><th>Số tiêu chí</th><th>Tiêu chí</th></tr></thead><tbody>${typeRows}</tbody></table></div>`;
    else if(t==='factory') document.getElementById('cat-body').innerHTML=CAT_NOTE.factory+`<div class="tbl-wrap"><table><thead><tr><th>Nhà máy</th><th>PO hiện tại</th></tr></thead><tbody>${factories.map(f=>`<tr><td>${esc(f)}</td><td>${esc(POS.filter(p=>p.factory===f).length)}</td></tr>`).join('')}</tbody></table></div>`;
    else document.getElementById('cat-body').innerHTML=CAT_NOTE.buyer+`<div class="tbl-wrap"><table><thead><tr><th>Người mua</th><th>PO hiện tại</th></tr></thead><tbody>${buyers.map(b=>`<tr><td>${esc(b)}</td><td>${esc(POS.filter(p=>p.buyer===b).length)}</td></tr>`).join('')}</tbody></table></div>`;
  };
}

function renderSettings(){
  setPage('Cài đặt',`
    <div class="card" style="max-width:500px">
      <div style="font-weight:600;margin-bottom:16px">Quản lý dữ liệu</div>
      <div class="info-row"><span class="info-label">Phiếu kiểm tra</span><span class="info-value">${esc(DB.inspections.length)}</span></div>
      <div class="info-row"><span class="info-label">NCR</span><span class="info-value">${esc(DB.ncrs.length)}</span></div>
    </div>
    <div class="card" style="max-width:500px;margin-top:14px">
      <div style="font-weight:600;margin-bottom:12px">Thông tin</div>
      <div class="info-row"><span class="info-label">Phiên bản</span><span class="info-value">vhg-qc-web v1.0</span></div>
      <div class="info-row"><span class="info-label">Ngôn ngữ</span><span class="info-value">Tiếng Việt</span></div>
    </div>`);
}


// ── CAPA LIST ──
function renderCAPAList(){
  if(!DB.capas) DB.capas = [];
  const rows = DB.capas.map(c=>{
    const n = DB.ncrs.find(x=>x.id===c.ncrId)||{};
    const u = getUser(c.responsible);
    return `<tr onclick="showCAPADetail('${esc(c.id)}')">
      <td><strong>${esc(c.id)}</strong></td>
      <td>${esc(c.ncrId)}</td>
      <td>${esc(c.poId)}</td>
      <td>${esc(u.name)}</td>
      <td>${fmtDate(c.dueDate)}</td>
      <td><span class="badge ${c.status==='closed'?'approved':'pending'}">${c.status==='closed'?'Đã đóng':'Đang mở'}</span></td>
      <td><button class="btn btn-outline btn-sm">Xem</button></td>
    </tr>`;
  }).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">Chưa có CAPA nào</td></tr>`;

  setPage('CAPA', `
    <div class="tbl-wrap"><table>
      <thead><tr><th>Mã CAPA</th><th>NCR</th><th>PO</th><th>Phụ trách</th><th>Hạn</th><th>Trạng thái</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  `, `<button class="btn btn-primary" onclick="openCreateCAPAModal(null)">+ Tạo CAPA</button>`);
}

function showCAPADetail(id){
  const c = DB.capas.find(x=>x.id===id);
  if(!c) return;
  const u = getUser(c.responsible);
  openPanel(`CAPA: ${c.id}`, `
    <div class="info-row"><span class="info-label">NCR</span><span class="info-value">${esc(c.ncrId||'—')}</span></div>
    <div class="info-row"><span class="info-label">PO</span><span class="info-value">${esc(c.poId)}</span></div>
    <div class="info-row"><span class="info-label">Phụ trách</span><span class="info-value">${esc(u.name)}</span></div>
    <div class="info-row"><span class="info-label">Hạn</span><span class="info-value">${fmtDate(c.dueDate)}</span></div>
    <div class="info-row"><span class="info-label">Trạng thái</span><span class="info-value"><span class="badge ${c.status==='closed'?'approved':'pending'}">${c.status==='closed'?'Đã đóng':'Đang mở'}</span></span></div>
    <div style="margin:16px 0">
      <div class="section-title">Phân tích 5 Whys</div>
      ${[c.why1,c.why2,c.why3,c.why4,c.why5].filter(Boolean).map((w,i)=>`
        <div style="display:flex;gap:8px;margin-bottom:8px;font-size:13px">
          <span style="font-weight:700;color:var(--accent);flex-shrink:0">Why ${i+1}:</span>
          <span>${esc(w)}</span>
        </div>`).join('')}
    </div>
    <div style="margin-bottom:12px">
      <div class="form-label">Hành động khắc phục</div>
      <div style="font-size:13px;padding:10px;background:var(--bg);border-radius:7px;margin-top:6px">${esc(c.corrective)}</div>
    </div>
    <div style="margin-bottom:16px">
      <div class="form-label">Hành động phòng ngừa</div>
      <div style="font-size:13px;padding:10px;background:var(--bg);border-radius:7px;margin-top:6px">${esc(c.preventive)}</div>
    </div>
    ${c.status!=='closed'?`<button class="btn btn-success" onclick="closeCAPAConfirm('${esc(c.id)}')">✓ Đóng CAPA</button>`:''}
  `);
}

window.closeCAPAConfirm = function(id){
  openModal(`<div class="modal-title">Xác nhận đóng CAPA</div>
    <div style="color:var(--muted);font-size:13px;margin:12px 0">Tất cả hành động đã hoàn thành?</div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="closeModal()">Hủy</button>
      <button class="btn btn-success" onclick="doCloseCAPA('${id}')">Đóng CAPA</button>
    </div>`);
};

window.doCloseCAPA = function(id){
  const c = DB.capas.find(x=>x.id===id);
  if(c){ c.status='closed'; c.closedAt=new Date().toISOString(); saveDB(); }
  closeModal(); closePanel(); toast('Đã đóng CAPA','success');
  if(CURRENT_PAGE==='capa') renderCAPAList();
};

window.openCreateCAPAModal = function(ncrId){
  const ncr = ncrId ? DB.ncrs.find(x=>x.id===ncrId) : null;
  const qcOpts = USERS.filter(u=>['qc','lead'].includes(u.role)).map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');
  const tomorrow = new Date(Date.now()+7*86400000).toISOString().split('T')[0];
  openModal(`
    <div class="modal-title">Tạo CAPA</div>
    <div class="modal-sub">${ncr?`Liên kết với ${esc(ncr.id)} · ${esc(ncr.poId)}`:'CAPA độc lập'}</div>
    <div class="form-group"><label class="form-label">Why 1 *</label><input class="form-input" id="capa-w1" placeholder="Nguyên nhân trực tiếp..."></div>
    <div class="form-group"><label class="form-label">Why 2</label><input class="form-input" id="capa-w2" placeholder="Nguyên nhân sâu hơn..."></div>
    <div class="form-group"><label class="form-label">Why 3</label><input class="form-input" id="capa-w3"></div>
    <div class="form-group"><label class="form-label">Why 4</label><input class="form-input" id="capa-w4"></div>
    <div class="form-group"><label class="form-label">Why 5</label><input class="form-input" id="capa-w5"></div>
    <div class="form-group"><label class="form-label">Hành động khắc phục *</label><textarea class="form-textarea" id="capa-corr" placeholder="Mô tả hành động khắc phục..."></textarea></div>
    <div class="form-group"><label class="form-label">Hành động phòng ngừa *</label><textarea class="form-textarea" id="capa-prev" placeholder="Mô tả hành động phòng ngừa..."></textarea></div>
    <div class="form-group"><label class="form-label">Phụ trách *</label><select class="form-select" id="capa-resp">${qcOpts}</select></div>
    <div class="form-group"><label class="form-label">Hạn hoàn thành *</label><input type="date" class="form-input" id="capa-due" value="${tomorrow}"></div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="closeModal()">Hủy</button>
      <button class="btn btn-primary" onclick="submitCAPACreate('${ncrId||''}')">Tạo CAPA →</button>
    </div>
  `);
};

window.submitCAPACreate = function(ncrId){
  const w1 = document.getElementById('capa-w1').value.trim();
  const corr = document.getElementById('capa-corr').value.trim();
  const prev = document.getElementById('capa-prev').value.trim();
  const resp = document.getElementById('capa-resp').value;
  const due = document.getElementById('capa-due').value;
  if(!w1||!corr||!prev||!resp||!due){ toast('Điền đầy đủ các trường bắt buộc','error'); return; }
  const ncr = ncrId ? DB.ncrs.find(x=>x.id===ncrId) : null;
  const id = window.__vhg.newId('CAPA');
  if(!DB.capas) DB.capas=[];
  DB.capas.push({id,ncrId:ncrId||null,poId:ncr?ncr.poId:'',
    why1:w1,why2:document.getElementById('capa-w2').value,
    why3:document.getElementById('capa-w3').value,why4:document.getElementById('capa-w4').value,
    why5:document.getElementById('capa-w5').value,corrective:corr,preventive:prev,
    responsible:resp,dueDate:due,status:'open',closedAt:null,createdAt:new Date().toISOString()});
  if(ncr){ ncr.capaId=id; }
  saveDB(); closeModal(); closePanel(); toast(`Đã tạo ${id}`,'success');
  if(CURRENT_PAGE==='capa') renderCAPAList();
  else if(CURRENT_PAGE==='ncr') renderNCR();
};

// ── LOADING CONTAINER ──
function renderLoading(){
  if(!DB.loads) DB.loads=[];
  const cards = DB.loads.map(l=>`
    <div class="card" style="cursor:pointer" onclick="showLoadDetail('${esc(l.id)}')">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-weight:700">${esc(l.id)} · ${esc(l.containerNo||'Chưa có số')}</div>
          <div style="font-size:12px;color:var(--muted)">${esc(l.poId)} · ${fmtDate(l.date)}</div>
        </div>
        ${loadBadge(l)}
      </div>
    </div>`).join('') || `<div class="empty-state"><div class="es-icon">🚢</div><p><b>Chưa có lệnh đóng container</b></p><p style="color:var(--muted);font-size:13px;max-width:340px;margin:6px auto 0">${can('assign')?'Bấm “+ Tạo lệnh đóng” để giao QC kiểm container: số container, hút ẩm, ảnh seal — QC nộp, bạn duyệt rồi xuất báo cáo.':'Khi Lead giao lệnh đóng container cho bạn, lệnh sẽ hiện ở đây.'}</p>${can('assign')?'<button class="btn btn-primary" style="margin-top:12px" onclick="openCreateLoadModal()">+ Tạo lệnh đóng</button>':''}</div>`;

  setPage('Đóng container', cards,
    can('assign')?`<button class="btn btn-primary" onclick="openCreateLoadModal()">+ Tạo lệnh đóng</button>`:'');
}

window.openCreateLoadModal = function(){
  const poOpts = POS.map(p=>`<option value="${esc(p.id)}">${esc(p.id)} — ${esc(p.product)}</option>`).join('');
  const qcOpts = USERS.filter(u=>u.role==='qc').map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');
  const today = localISODate();
  openModal(`
    <div class="modal-title">Tạo lệnh đóng container</div>
    <div class="form-group"><label class="form-label" for="load-po">PO *</label>
      <input class="form-input" id="load-po-q" placeholder="Tìm PO, sản phẩm, nhà máy…" autocomplete="off" aria-label="Tìm PO" oninput="filterLoadPO(this.value)" style="margin-bottom:6px">
      <select class="form-select" id="load-po">${poOpts}</select></div>
    <div class="form-group"><label class="form-label">Số container</label><input class="form-input" id="load-container" placeholder="VD: CSQU3054383 (để trống nếu chưa có)"></div>
    <div class="form-group"><label class="form-label">Ngày đóng hàng</label><input type="date" class="form-input" id="load-date" value="${today}"></div>
    <div class="form-group"><label class="form-label">Phân công QC *</label><select class="form-select" id="load-qc">${qcOpts}</select></div>
    <div class="form-group"><label class="form-label">Ghi chú / hướng dẫn cho QC</label><textarea class="form-textarea" id="load-note" rows="2" placeholder="VD: kiểm hút ẩm 10 gói, chụp seal…"></textarea></div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="closeModal()">Hủy</button>
      <button class="btn btn-primary" onclick="submitCreateLoad()">Tạo lệnh →</button>
    </div>
  `);
};

function filterLoadPO(q){
  const sel=document.getElementById('load-po'); if(!sel) return;
  const t=String(q||'').trim().toLowerCase(); let first=null;
  [...sel.options].forEach(o=>{const po=getPO(o.value);const hit=!t||[po.id,po.product,po.factory,po.buyer].join(' ').toLowerCase().includes(t);o.hidden=!hit;o.disabled=!hit;if(hit&&!first)first=o;});
  if(sel.selectedOptions[0]?.hidden&&first) sel.value=first.value;
}
window.submitCreateLoad = function(){
  const poId = document.getElementById('load-po').value;
  const containerNo = normContainerNo(document.getElementById('load-container').value);
  if(containerNo && !isValidISO6346(containerNo) && !confirm(`Số container "${containerNo}" không đúng chuẩn ISO 6346 (4 chữ + 7 số, số kiểm tra). Vẫn lưu?`)) return;
  const date = document.getElementById('load-date').value;
  const qcId = document.getElementById('load-qc').value;
  if(!poId||!qcId){ toast('Chọn PO và QC','error'); return; }
  if(!DB.loads) DB.loads=[];
  const id = window.__vhg.newId('LOAD');
  const tpl = TEMPLATES.loading;
  const checklistItems = tpl.map(([itemId,label,spec,type])=>({id:itemId,label,spec,type,result:null,note:'',value:''}));
  DB.loads.push({id,poId,containerNo,date:date||new Date().toISOString().split('T')[0],
    assignedTo:qcId,createdBy:ME.id,status:'open',checklistItems,note:(document.getElementById('load-note')?.value||'').trim().slice(0,1000),createdAt:new Date().toISOString()});
  saveDB(); closeModal(); toast(`Đã tạo ${id}`,'success'); renderLoading();
};

// ── Đóng container: QC nhập số liệu/ghi chú/ảnh → Nộp → Lead Duyệt (khoá) hoặc Trả lại kèm lý do → Xuất báo cáo ──
const LOAD_ST={open:['pending','Đang đóng'],rejected:['rejected','Bị trả lại'],submitted:['submitted','Chờ duyệt'],done:['submitted','Chờ duyệt'],approved:['approved','Đã duyệt']};
function loadBadge(l){const s=LOAD_ST[l.status]||LOAD_ST.open;return `<span class="badge ${s[0]}">${s[1]}</span>`;}
function loadEditable(l){ // QC được giao sửa khi đang đóng/bị trả lại; Lead/Admin sửa đến khi duyệt
  if(l.status==='approved') return false;
  if(can('assign')) return true;
  return l.assignedTo===ME.id&&(!l.status||l.status==='open'||l.status==='rejected');
}
function loadFind(id){return (DB.loads||[]).find(x=>x.id===id);}
window.showLoadDetail = function(id){
  const l = loadFind(id); if(!l) return;
  const u = getUser(l.assignedTo), ed = loadEditable(l), sid = esc(id);
  const answered = l.checklistItems.filter(i=>i.result).length;
  const items = l.checklistItems.map((item,idx)=>`
    <div class="review-item ld-item">
      <div style="flex:1;min-width:0">
        <div class="ri-label">${idx+1}. ${esc(item.label)}</div>
        ${item.spec?`<div class="ri-note">${esc(item.spec)}</div>`:''}
        ${item.type==='number'?`<div class="ld-val"><input class="form-input" type="number" inputmode="decimal" placeholder="Nhập số…" value="${esc(item.value??'')}" ${ed?'':'disabled'} onchange="setLoadVal('${sid}',${idx},this.value)"></div>`:''}
        ${ed?`<input class="form-input ld-note" placeholder="Ghi chú…" value="${esc(item.note||'')}" onchange="setLoadNote('${sid}',${idx},this.value)">`:(item.note?`<div class="ri-note">📝 ${esc(item.note)}</div>`:'')}
      </div>
      <div class="ld-res">
        ${['pass','fail','na'].map(r=>`<button class="btn btn-sm ${item.result===r?(r==='pass'?'btn-success':r==='fail'?'btn-danger':'btn-outline'):'btn-outline'}" ${ed?'':'disabled'} onclick="setLoadItem('${sid}',${idx},'${r}')">${r==='pass'?'ĐẠT':r==='fail'?'LỖI':'N/A'}</button>`).join('')}
      </div>
    </div>`).join('');
  const isQC = l.assignedTo===ME.id;
  const actions = [];
  if(ed && isQC) actions.push(`<button class="btn btn-primary" onclick="submitLoad('${sid}')">Nộp để Lead duyệt →</button>`);
  if(can('assign') && (l.status==='submitted'||l.status==='done')){
    actions.push(`<button class="btn btn-success" onclick="approveLoad('${sid}')">✓ Duyệt</button>`);
    actions.push(`<button class="btn btn-outline" onclick="rejectLoad('${sid}')">↩ Trả lại</button>`);
  }
  actions.push(`<button class="btn btn-outline" onclick="printLoad('${sid}')">⎙ Xuất báo cáo</button>`);
  openPanel(`Đóng container: ${l.id}`, `
    <div style="margin-bottom:10px">${loadBadge(l)}</div>
    ${l.status==='rejected'&&l.rejectReason?`<div class="ld-warn">↩ Lead trả lại: ${esc(l.rejectReason)}</div>`:''}
    ${l.note?`<div class="ld-memo">📝 Ghi chú giao việc: ${esc(l.note)}</div>`:''}
    <div class="info-row"><span class="info-label">PO</span><span class="info-value">${esc(l.poId)}</span></div>
    <div class="info-row"><span class="info-label">Container</span><span class="info-value">${ed?`<input class="form-input" value="${esc(l.containerNo||'')}" placeholder="VD: MSUN6953843" onchange="setLoadHeader('${sid}','containerNo',this.value)">`:esc(l.containerNo||'—')}</span></div>
    <div class="info-row"><span class="info-label">Ngày đóng</span><span class="info-value">${ed?`<input class="form-input" type="date" value="${esc(l.date||'')}" onchange="setLoadHeader('${sid}','date',this.value)">`:fmtDate(l.date)}</span></div>
    <div class="info-row"><span class="info-label">QC</span><span class="info-value">${esc(u.name)}</span></div>
    ${l.approvedAt?`<div class="info-row"><span class="info-label">Duyệt</span><span class="info-value">${esc(getUser(l.approvedBy).name||'')} · ${fmtDate(l.approvedAt)}</span></div>`:''}
    <div style="margin:16px 0;font-size:13px;color:var(--muted)">${answered}/${esc(l.checklistItems.length)} tiêu chí đã kiểm${ed?'':' · 🔒 chỉ xem'}</div>
    ${items}
    <div class="ld-actions">${actions.join('')}</div>
  `);
};
window.setLoadItem = function(id,idx,result){ const l=loadFind(id); if(!l||!loadEditable(l)) return; l.checklistItems[idx].result=result; saveDB(); showLoadDetail(id); };
window.setLoadVal = function(id,idx,v){ const l=loadFind(id); if(!l||!loadEditable(l)) return; l.checklistItems[idx].value=String(v).trim(); saveDB(); };
window.setLoadNote = function(id,idx,v){ const l=loadFind(id); if(!l||!loadEditable(l)) return; l.checklistItems[idx].note=String(v).slice(0,1000); saveDB(); };
window.setLoadHeader = function(id,key,v){
  const l=loadFind(id); if(!l||!loadEditable(l)||(key!=='containerNo'&&key!=='date')) return;
  if(key==='containerNo'){ v=normContainerNo(v); if(v&&!isValidISO6346(v)) toast(`"${v}" không khớp số kiểm tra ISO 6346 — đã lưu, hãy đối chiếu lại trên vỏ container`,'warning'); }
  l[key]=v; saveDB();
};
window.submitLoad = function(id){
  const l=loadFind(id); if(!l||!loadEditable(l)) return;
  const miss=l.checklistItems.filter(i=>!i.result||(i.type==='number'&&i.result!=='na'&&String(i.value??'')===''));
  if(miss.length){ toast(`Còn ${miss.length} mục chưa kiểm hoặc chưa nhập số (vd: ${miss[0].label})`,'error'); return; }
  l.status='submitted'; l.submittedAt=new Date().toISOString(); l.completedAt=l.submittedAt;
  saveDB(); closePanel(); toast('Đã nộp — chờ Lead duyệt ✓','success'); renderLoading();
};
window.approveLoad = function(id){
  const l=loadFind(id); if(!l||!can('assign')) return;
  l.status='approved'; l.approvedAt=new Date().toISOString(); l.approvedBy=ME.id; l.rejectReason='';
  saveDB(); showLoadDetail(id); toast('Đã duyệt lệnh đóng container ✓','success'); renderLoading();
};
window.rejectLoad = function(id){
  const l=loadFind(id); if(!l||!can('assign')) return;
  const r=prompt('Lý do trả lại cho QC:'); if(r===null) return;
  if(!r.trim()){ toast('Cần nhập lý do','error'); return; }
  l.status='rejected'; l.rejectReason=r.trim().slice(0,1000);
  saveDB(); showLoadDetail(id); toast('Đã trả lại cho QC','success'); renderLoading();
};
window.finalizeLoad = window.submitLoad; // tên cũ
window.printLoad = function(id){
  const l=loadFind(id); if(!l) return; const po=getPO(l.poId), u=getUser(l.assignedTo);
  const rl={pass:'ĐẠT',fail:'LỖI',na:'N/A'};
  const rows=l.checklistItems.map((it,k)=>`<tr><td>${k+1}</td><td>${esc(it.label)}<div class="sp">${esc(it.spec||'')}</div></td><td>${esc(it.value??'')}</td><td class="r-${esc(it.result||'')}">${rl[it.result]||'—'}</td><td>${esc(it.note||'')}</td></tr>`).join('');
  const photos=l.checklistItems.flatMap((it,k)=>(it.photos||[]).map(p=>`<figure><img src="${esc(p.url)}"><figcaption>${k+1}. ${esc(it.label)}</figcaption></figure>`)).join('');
  const w=window.open('','_blank'); if(!w){ toast('Trình duyệt chặn cửa sổ in — cho phép popup rồi thử lại','error'); return; }
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Loading report ${esc(l.containerNo||l.id)}</title>
  <style>body{font:13px Arial,sans-serif;margin:24px;color:#111}h1{font-size:18px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin:10px 0}td,th{border:1px solid #999;padding:5px 7px;text-align:left;vertical-align:top}.sp{color:#666;font-size:11px}.r-pass{color:#15803d;font-weight:700}.r-fail{color:#b91c1c;font-weight:700}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}figure{margin:0}img{width:100%;border:1px solid #ccc}figcaption{font-size:11px;color:#555}</style>
  <h1>CONTAINER LOADING REPORT</h1>
  <table><tr><th>PO#</th><td>${esc(l.poId)}</td><th>Container No.</th><td>${esc(l.containerNo||'')}</td></tr>
  <tr><th>Product</th><td>${esc(po.product)}</td><th>Loading date</th><td>${fmtDate(l.date)}</td></tr>
  <tr><th>Factory</th><td>${esc(po.factory)}</td><th>QC</th><td>${esc(u.name)}</td></tr>
  <tr><th>Status</th><td>${(LOAD_ST[l.status]||LOAD_ST.open)[1]}</td><th>Approved</th><td>${l.approvedAt?esc(getUser(l.approvedBy).name||'')+' · '+fmtDate(l.approvedAt):'—'}</td></tr></table>
  <table><tr><th>#</th><th>Check item</th><th>Value</th><th>Result</th><th>Note</th></tr>${rows}</table>
  ${photos?`<h3>Photos</h3><div class="g">${photos}</div>`:''}`);
  w.document.close(); setTimeout(()=>w.print(),400);
};

// ── Tạo PO thủ công (dự phòng khi Base chưa nối) — Lead/Admin; ghi qua API admin rồi đồng bộ về ──
let PO_NEW_LINES = 1;
function poLineRow(k){
  return `<div class="pn-line" data-k="${k}">
    <input class="form-input" data-f="code" placeholder="Mã hàng *">
    <input class="form-input" data-f="name" placeholder="Tên hàng *">
    <input class="form-input" data-f="qty" type="number" inputmode="numeric" min="0" placeholder="SL *">
    <input class="form-input" data-f="unit" placeholder="ĐVT" value="pcs">
  </div>`;
}
function openCreatePO(){
  if(!can('assign')){ toast('Chỉ Lead/Admin được tạo PO','error'); return; }
  PO_NEW_LINES = 1;
  openModal(`
    <div class="modal-title">Tạo PO thủ công</div>
    <div class="modal-sub">Dùng khi PO chưa về từ Base. Nếu sau đó Base gửi PO cùng số, thông tin sẽ được cập nhật theo Base.</div>
    <div class="ci-2col">
      <div class="form-group"><label class="form-label">Số PO *</label><input class="form-input" id="pn-id" placeholder="VD: 56191"></div>
      <div class="form-group"><label class="form-label">Ngày giao (ETD)</label><input type="date" class="form-input" id="pn-etd"></div>
    </div>
    <div class="form-group"><label class="form-label">Sản phẩm *</label><input class="form-input" id="pn-product" placeholder="Tên sản phẩm chính"></div>
    <div class="ci-2col">
      <div class="form-group"><label class="form-label">Nhà máy *</label><input class="form-input" id="pn-factory" list="pn-factories"></div>
      <div class="form-group"><label class="form-label">Người mua *</label><input class="form-input" id="pn-buyer" list="pn-buyers"></div>
    </div>
    <datalist id="pn-factories">${[...new Set(POS.map(p=>p.factory).filter(x=>x&&x!=='?'))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
    <datalist id="pn-buyers">${[...new Set(POS.map(p=>p.buyer).filter(x=>x&&x!=='?'))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
    <div class="form-group"><label class="form-label">Dòng hàng (PO lines) *</label>
      <div id="pn-lines">${poLineRow(0)}</div>
      <button class="btn btn-outline btn-sm" style="margin-top:8px" onclick="addPOLine()">+ Thêm dòng</button>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="closeModal()">Hủy</button>
      <button class="btn btn-primary" id="pn-save" onclick="submitCreatePO()">Tạo PO →</button>
    </div>`);
}
function addPOLine(){ document.getElementById('pn-lines').insertAdjacentHTML('beforeend',poLineRow(PO_NEW_LINES++)); }
async function submitCreatePO(){
  const v=id=>(document.getElementById(id)?.value||'').trim();
  let num=v('pn-id').replace(/^PO[-\s]*/i,'');
  if(!/^[A-Za-z0-9._-]{1,74}$/.test(num)){ toast('Số PO chỉ gồm chữ, số, . _ - (không dấu cách)','error'); return; }
  const id='PO-'+num;
  const product=v('pn-product'), factory=v('pn-factory'), buyer=v('pn-buyer'), etd=v('pn-etd')||null;
  if(!product||!factory||!buyer){ toast('Điền Sản phẩm, Nhà máy, Người mua','error'); return; }
  const lines=[...document.querySelectorAll('#pn-lines .pn-line')].map(r=>{const g=f=>(r.querySelector(`[data-f="${f}"]`).value||'').trim();
    return {code:g('code'),name:g('name'),qty:g('qty'),unit:g('unit')||'pcs'};}).filter(l=>l.code||l.name||l.qty);
  if(!lines.length){ toast('Cần ít nhất 1 dòng hàng','error'); return; }
  const bad=lines.find(l=>!l.code||!l.name||l.qty===''||!(Number(l.qty)>=0)||!Number.isInteger(Number(l.qty)));
  if(bad){ toast('Mỗi dòng cần Mã, Tên và Số lượng (số nguyên ≥ 0)','error'); return; }
  if(POS.some(p=>p.id===id)&&!confirm(`${id} đã có — ghi đè thông tin PO này?`)) return;
  const btn=document.getElementById('pn-save'); if(btn){btn.disabled=true;btn.textContent='Đang lưu…';}
  try{
    await window.__vhg.savePO(id,{product,factory,buyer,etd,lines:lines.map(l=>({...l,qty:Number(l.qty)}))});
    closeModal(); toast(`Đã tạo ${id} ✓`,'success');
    if(CURRENT_PAGE==='pos') renderPOs();
  }catch(e){
    toast(e&&e.kind==='network'?'Tạo PO cần có mạng — thử lại khi online':((e&&e.message)||'Không tạo được PO'),'error');
    if(btn){btn.disabled=false;btn.textContent='Tạo PO →';}
  }
}

// ── PDF EXPORT ──
function printReport(insId){
  const ins = DB.inspections.find(i=>i.id===insId);
  if(!ins) return;
  const po = getPO(ins.poId);
  const u = getUser(ins.assignedTo);
  const t = TYPES[ins.type]||{code:'??',name:ins.type};
  const items = (ins.checklistItems||[]);
  const passed = items.filter(i=>i.result==='pass').length;
  const failed = items.filter(i=>i.result==='fail').length;
  const na = items.filter(i=>i.result==='na').length;
  const overall = failed===0 ? 'PASS' : failed<=2 ? 'PENDING' : 'FAIL';
  const overallColor = overall==='PASS'?'#16a34a':overall==='PENDING'?'#d97706':'#dc2626';

  const rows = items.map((item,i)=>`
    <tr>
      <td style="text-align:center">${i+1}</td>
      <td><strong>${esc(item.label)}</strong></td>
      <td style="font-size:11px">${esc(item.spec||'')}</td>
      <td style="font-size:11px">${esc(item.value||'')}</td>
      <td style="text-align:center;font-weight:700;color:${item.result==='pass'?'#16a34a':item.result==='fail'?'#dc2626':'#6b7280'}">${item.result==='pass'?'✓ ĐẠT':item.result==='fail'?'✗ KHÔNG ĐẠT':item.result==='na'?'N/A':'—'}</td>
      <td style="font-size:11px">${esc(item.note||'')}</td>
    </tr>`).join('');

  const ncrSection = DB.ncrs.filter(n=>n.inspId===insId).map(n=>`
    <tr><td>${esc(n.id)}</td><td>${esc(n.checkpointLabel)}</td><td>${{critical:'Nghiêm trọng',major:'Lớn',minor:'Nhỏ'}[n.severity]||esc(n.severity)}</td><td>${esc(n.desc)}</td><td>${{open:'Đang mở','in-progress':'Đang xử lý',closed:'Đã đóng'}[n.status]||n.status}</td></tr>`).join('');

  const photos = collectPhotos(ins);
  const stageSec = ins.stages ? `<div style="font-weight:700;margin:10px 0 6px">BÁO CÁO ẢNH THEO CÔNG ĐOẠN / PHOTO LOG</div><table class="info-table"><thead><tr><th style="width:30px">Stt</th><th>Công đoạn</th><th>Ngày</th><th>Mô tả</th><th>Vấn đề</th><th>Cách xử lý</th></tr></thead><tbody>${ins.stages.map((s,k)=>`<tr><td>${k+1}</td><td>${esc(s.name)}</td><td>${s.date?fmtDate(s.date):''}</td><td>${esc(s.desc)}</td><td>${esc(s.issue)}</td><td>${esc(s.fix)}</td></tr>`).join('')}</tbody></table>` : '';
  const photoSec = photos.length ? `<div style="font-weight:700;margin:10px 0 6px">HÌNH ẢNH / PHOTOS (${esc(photos.length)})</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px">${photos.map(p=>`<div style="border:1px solid #999;padding:4px;break-inside:avoid"><img src="${esc(p.url)}" style="width:100%;height:170px;object-fit:cover;display:block"><div style="font-size:10px;text-align:center;margin-top:3px">${esc(p.label)}</div></div>`).join('')}</div>` : '';

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>BM-VHGLF-02 ${esc(ins.id)}</title>
  <style>
    body{font-family:'Times New Roman',serif;font-size:12px;margin:20px;color:#000}
    h1{font-size:14px;text-align:center;margin:0}
    h2{font-size:13px;text-align:center;margin:4px 0 16px}
    .header-table{width:100%;border-collapse:collapse;margin-bottom:10px}
    .header-table td{padding:4px 8px;font-size:11px}
    .info-table{width:100%;border-collapse:collapse;margin-bottom:16px}
    .info-table td,.info-table th{border:1px solid #000;padding:5px 8px;font-size:11px}
    .info-table th{background:#f0f0f0;font-weight:700}
    .check-table{width:100%;border-collapse:collapse;margin-bottom:16px}
    .check-table td,.check-table th{border:1px solid #000;padding:4px 6px;font-size:11px;vertical-align:top}
    .check-table th{background:#e0e0e0;font-weight:700;text-align:center}
    .summary{margin:16px 0;padding:12px;border:2px solid #000}
    .overall{font-size:16px;font-weight:700;text-align:center;color:${overallColor}}
    .sig-row{display:flex;justify-content:space-around;margin-top:30px}
    .sig-box{text-align:center;width:160px}
    .sig-line{border-top:1px solid #000;margin-top:40px;font-size:11px}
    @media print{body{margin:10px}}
  </style></head><body>
  <table class="header-table">
    <tr>
      <td style="width:70%">
        <div style="font-weight:700;font-size:13px">CÔNG TY CỔ PHẦN XUẤT NHẬP KHẨU VIỆT HỒNG</div>
        <div>VIET HONG EXPORT - IMPORT JOINT STOCK COMPANY / 越鸿进出口股份公司</div>
      </td>
      <td style="text-align:right">
        <div style="font-weight:700">REPORT ${esc(t.name.toUpperCase())} / ${esc(t.code)}</div>
        <div>夹板检验报告</div>
        <div style="color:#888">BM-VHGLF-02</div>
      </td>
    </tr>
  </table>
  <hr>
  <table class="info-table">
    <tr><th>Phiếu KT / Inspection ID</th><td>${esc(ins.id)}</td><th>Ngày / Date</th><td>${fmtDate(ins.submittedAt||new Date().toISOString())}</td></tr>
    <tr><th>PO Number</th><td>${esc(po.id)}</td><th>Nhà máy / Factory</th><td>${esc(po.factory)}</td></tr>
    <tr><th>Sản phẩm / Product</th><td colspan="3">${esc(po.product)}</td></tr>
    <tr><th>Buyer</th><td>${esc(po.buyer)}</td><th>QC Inspector</th><td>${esc(u.name)}</td></tr>
    <tr><th>Tổng SL / Qty</th><td>${esc(po.qty)} pcs</td><th>Loại KT / Type</th><td>${typeChipText(ins.type)}</td></tr>
  </table>
  <table class="check-table">
    <thead><tr><th style="width:30px">Stt</th><th>Item / Hạng mục</th><th>Tiêu chuẩn / Spec</th><th style="width:80px">Giá trị / Value</th><th style="width:80px">Kết quả / Result</th><th>Ghi chú / Note</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${stageSec}
  ${photoSec}
  <div class="summary">
    <div style="display:flex;justify-content:space-around;margin-bottom:8px">
      <div>Đạt / Pass: <strong style="color:#16a34a">${passed}</strong></div>
      <div>Không đạt / Fail: <strong style="color:#dc2626">${failed}</strong></div>
      <div>N/A: <strong style="color:#6b7280">${na}</strong></div>
    </div>
    <div class="overall">KẾT QUẢ TỔNG: ${overall} / 总体结果: ${overall}</div>
  </div>
  ${ncrSection?`<div style="font-weight:700;margin-bottom:6px">Vấn đề phát sinh / NCR:</div>
  <table class="info-table"><thead><tr><th>NCR ID</th><th>Tiêu chí</th><th>Mức độ</th><th>Mô tả</th><th>TT</th></tr></thead><tbody>${ncrSection}</tbody></table>`:''}
  <div class="sig-row">
    <div class="sig-box"><div class="sig-line">QC Inspector<br>${esc(u.name)}</div></div>
    <div class="sig-box"><div class="sig-line">QC Lead / Trưởng QC</div></div>
    <div class="sig-box"><div class="sig-line">Nhà máy / Factory</div></div>
  </div>
  </body></html>`;

  const w = window.open('','_blank');
  w.document.write(html);
  w.document.close();
  printWhenReady(w,0);
}

function typeChipText(key){ const t=TYPES[key]||{}; return t.name||key; }

// ═══════════════ PHOTOS · REASSIGN · FOLLOW · NOTIFY · PHOTO LOG · SHIP BLOCK ═══════════════
function esc(s){ return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
// Pentest PT-01: check results end up in class="" — only the values the UI itself produces get through.
function resCls(v){ return ['pass','fail','na','pending'].includes(v)?v:''; }
// ── Helpers called from on*="" attributes. Inline handlers must stay plain calls like fn('a',1,this.value)
//    so they run under a CSP without 'unsafe-inline' (interpreted by src/core/inline-handlers.ts).
function hideSoon(id){ setTimeout(()=>{const l=document.getElementById(id);l&&(l.hidden=true)},180); }
function ccReopen(el){ if(el.classList.contains('cc-done')&&!el.classList.contains('cc-open')) el.classList.add('cc-open'); }
function toggleClosest(el,sel,cls){ el.closest(sel)?.classList.toggle(cls); }
function rememberOpen(el,key){ try{localStorage.setItem(key,el.open?'1':'0')}catch(e){} }
function autoGrow(el){ el.style.height='auto'; el.style.height=el.scrollHeight+'px'; }
function dfSetDefect(id,k,v){ dfSet(id,`doc.defects.${k}.d`,v); const m=TC_DEFECTS.find(x=>x[0]===v); if(m) dfSet(id,`doc.defects.${k}.sev`,m[1],1); }
function toggleRowOpen(ev,el){ if(!ev.target.closest('input,button,select,textarea,label,a,img')) el.classList.toggle('open'); }
function goHash(h){ location.hash=h; }
function scrollToSoon(id){ setTimeout(()=>document.getElementById(id)?.scrollIntoView({block:'center'}),60); }
function closeSearchSoon(){ setTimeout(()=>{const p=document.getElementById('spop');p&&p.remove();document.querySelector('.topbar').classList.remove('srch')},180); }
function toggleSidePanelFull(){ const p=document.getElementById('side-panel');p.classList.toggle('full');try{localStorage.setItem('vhg-sp-full',p.classList.contains('full')?'1':'')}catch(e){} }
/** Print window without an inline <script> (blocked by CSP): print from the opener once images are loaded. */
function printWhenReady(w,delay){ setTimeout(()=>{const imgs=[...w.document.images].filter(i=>!i.complete);Promise.all(imgs.map(i=>new Promise(r=>{i.onload=i.onerror=r}))).then(()=>{w.focus();w.print();});},delay); }
function nowISO(){ return new Date().toISOString(); }
function gi(id){ return DB.inspections.find(i=>i.id===id); }
const PHL_STAGES = ['Lắp ráp linh kiện','Chà nhám / thành hình / độ ẩm','Khoan lỗ / kiểm xử lý','Phun UV / chà nhám / kiểm','Sơn (màu, độ bóng)','Bắt bộ / ráp thử'];

function ensureDB(){
  if(!DB) return;
  DB.notifications = DB.notifications||[];
  DB.shipExceptions = DB.shipExceptions||{};
  DB.loads = DB.loads||[];
  DB.inspections.forEach(i=>{ i.photos=i.photos||[]; i.history=i.history||[]; i.followers=i.followers||[]; });
  DB.ncrs.forEach(n=>{ n.photos=n.photos||[]; n.followers=n.followers||[]; });
  if(DB._v2) return;
  DB._v2 = true;
  const ago = h=>new Date(Date.now()-h*3600000).toISOString();
  DB.inspections.forEach(i=>{
    if(!i.history.length) i.history.push({at:ago(96),by:i.createdBy||'lead1',action:'assign',to:i.assignedTo});
    if(i.submittedAt) i.history.push({at:i.submittedAt,by:i.assignedTo,action:'submit'});
  });
  const i1 = DB.inspections.find(i=>i.id==='INS-001'); if(i1) i1.followers=['mer1'];
  // QA BUG-9: prototype seed records are created by the server demo seed (reset-demo), never by the client —
  // client-made records/notifications 'by:system' are rejected on sync and pollute real data.
  if(window.__vhgClientSeed){
  if(!DB.inspections.some(i=>i.type==='PHL')) DB.inspections.push({id:'INS-009',type:'PHL',poId:'DOOR-TRIAL-GALAXY',assignedTo:'qc1',createdBy:'lead1',
    dueDate:new Date(Date.now()+4*86400000).toISOString(),status:'pending',submittedAt:null,checklistItems:null,photos:[],
    history:[{at:ago(5),by:'lead1',action:'assign',to:'qc1'}],followers:['mer1']});
  [['lead1','D.Ly đã nộp phiếu INS-001 (PO-48150)',{kind:'insp',id:'INS-001'},2],
   ['lead1','Bùi Thái Văn đã nộp phiếu INS-002 (PO-48153)',{kind:'insp',id:'INS-002'},20],
   ['lead1','D.Ly tạo NCR-0311-01 (PO-48150): Assembly OK',{kind:'ncr',id:'NCR-0311-01'},48],
   ['qc1','Mr. Tín giao INS-009 (DOOR-TRIAL-GALAXY) cho bạn',{kind:'insp',id:'INS-009'},5],
   ['qc1','Mr. Tín giao INS-006 (PO-48150) cho bạn',{kind:'insp',id:'INS-006'},30],
   ['mer1','Bạn được thêm theo dõi INS-001 (PO-48150)',{kind:'insp',id:'INS-001'},3]
  ].forEach(([to,text,ref,h],k)=>DB.notifications.push({id:'N-seed-'+k,to,text,ref,at:ago(h),read:false,by:'system'}));
  }
}

// ── photos ──
// Photos are processed (orientation, resize, compression, thumbnail), saved as Blobs in
// IndexedDB BEFORE the callback runs, and referenced by stable URLs /files/<uuid>/full.
// The service worker serves those URLs from the device (offline) or the server.
function pickPhotos(cb){ window.__vhg.pickPhotos(cb); }
function pushPhotos(arr,urls){ urls.forEach(u=>arr.push({url:u,at:nowISO(),by:ME.id})); }
function thumbUrl(u){ return window.__vhg.thumbUrl(u); }
function thumbsHtml(photos,del){
  if(!photos||!photos.length) return '';
  return `<div class="thumbs">${photos.map((p,j)=>`<div class="thumb-wrap">${window.__vhg.photoBadge(p.url)}<img class="thumb" loading="lazy" decoding="async" src="${thumbUrl(p.url)}" alt="${esc(p.caption||'Ảnh')}" data-u="${esc(p.url)}" onclick="viewPhoto(this.dataset.u)">${del?`<button class="thumb-del" aria-label="Xoá ảnh" onclick="event.stopPropagation();${del(j)}">✕</button>`:''}</div>`).join('')}</div>`;
}
window.viewPhoto = src=>window.__vhg.viewPhoto(src);

function collectPhotos(ins){
  return [
    ...(ins.checklistItems||[]).flatMap(it=>(it.photos||[]).map(p=>({...p,label:it.label}))),
    ...(ins.photos||[]).map(p=>({...p,label:'Ảnh hiện trường'})),
    ...(ins.stages||[]).flatMap(s=>(s.photos||[]).map(p=>({...p,label:s.name})))
  ];
}
function photoAdded(ins,n){
  notify(ins.followers||[],`${ME.name} thêm ${n} ảnh vào ${ins.id} (${ins.poId})`,{kind:'insp',id:ins.id});
  saveDB(); toast(`Đã thêm ${n} ảnh`,'success');
}
window.addItemPhotos=(id,idx)=>pickPhotos(urls=>{ const ins=gi(id), it=ins.checklistItems[idx]; it.photos=it.photos||[]; pushPhotos(it.photos,urls); photoAdded(ins,urls.length); renderInspForm(id); });
window.delItemPhoto=(id,idx,j)=>{ gi(id).checklistItems[idx].photos.splice(j,1); saveDB(); renderInspForm(id); };
window.addInspPhotos=id=>pickPhotos(urls=>{ const ins=gi(id); pushPhotos(ins.photos,urls); photoAdded(ins,urls.length); renderInspForm(id); });
window.delInspPhoto=(id,j)=>{ gi(id).photos.splice(j,1); saveDB(); renderInspForm(id); };
window.addStagePhotos=(id,s)=>pickPhotos(urls=>{ const ins=gi(id); pushPhotos(ins.stages[s].photos,urls); photoAdded(ins,urls.length); renderInspForm(id); });
window.delStagePhoto=(id,s,j)=>{ gi(id).stages[s].photos.splice(j,1); saveDB(); renderInspForm(id); };
window.setStage=(id,s,f,v)=>{ gi(id).stages[s][f]=v; };
window.addNcrPhotos=id=>pickPhotos(urls=>{ const n=DB.ncrs.find(x=>x.id===id); n.photos=n.photos||[]; pushPhotos(n.photos,urls);
  notify(n.followers||[],`${ME.name} thêm ${urls.length} ảnh vào ${id}`,{kind:'ncr',id}); saveDB(); toast(`Đã thêm ${urls.length} ảnh`,'success'); showNCRDetail(id); });
window.delNcrPhoto=(id,j)=>{ DB.ncrs.find(x=>x.id===id).photos.splice(j,1); saveDB(); showNCRDetail(id); };
window.addLoadPhotos=(id,idx)=>pickPhotos(urls=>{ const it=DB.loads.find(x=>x.id===id).checklistItems[idx]; it.photos=it.photos||[]; pushPhotos(it.photos,urls); saveDB(); toast(`Đã thêm ${urls.length} ảnh`,'success'); showLoadDetail(id); });
window.delLoadPhoto=(id,idx,j)=>{ DB.loads.find(x=>x.id===id).checklistItems[idx].photos.splice(j,1); saveDB(); showLoadDetail(id); };

// ── notifications ──
function notify(targets,text,ref){
  [...new Set(targets.filter(Boolean))].filter(u=>u!==ME?.id).forEach(uid=>
    DB.notifications.unshift({id:window.__vhg.newId('N'),to:uid,text,ref,at:nowISO(),read:false,by:ME?.id}));
}
function inspTargets(ins){ return [ins.assignedTo,ins.createdBy,...(ins.followers||[])]; }
function ncrTargets(n){ const ins=gi(n.inspId); return [n.createdBy,...(n.followers||[]),...(ins?inspTargets(ins):[])]; }
function myNotifs(){ return (DB.notifications||[]).filter(n=>n.to===ME.id); }
function updateBell(){
  const b=document.getElementById('bell-badge'); if(!b||!ME) return;
  const c=myNotifs().filter(n=>!n.read).length; b.textContent=c||''; b.style.display=c?'':'none';
}
window.toggleNotif=function(e){
  e.stopPropagation();
  const pop=document.getElementById('notif-pop');
  if(pop.classList.contains('show')){ pop.classList.remove('show'); return; }
  const list=myNotifs().slice(0,30);
  pop.innerHTML=`<div class="np-head"><b>Thông báo</b><button class="btn btn-outline btn-sm" onclick="markAllRead(event)">Đánh dấu đã đọc</button></div>
    ${list.map(n=>`<div class="np-item ${n.read?'':'unread'}" onclick="openNotif('${esc(n.id)}')"><div>${esc(n.text)}</div><div class="np-time">${timeAgo(n.at)}</div></div>`).join('')||'<div class="np-empty">Chưa có thông báo</div>'}`;
  pop.classList.add('show');
};
window.markAllRead=function(e){ e.stopPropagation(); myNotifs().forEach(n=>n.read=true); saveDB(); updateBell(); document.getElementById('notif-pop').classList.remove('show'); };
window.openNotif=function(nid){
  const n=DB.notifications.find(x=>x.id===nid); if(!n) return;
  n.read=true; saveDB(); updateBell(); document.getElementById('notif-pop').classList.remove('show');
  if(!n.ref) return;
  if(n.ref.kind==='ncr') showNCRDetail(n.ref.id);
  else if(n.ref.kind==='po') showPODetail(n.ref.id);
  else showInspDetail(n.ref.id);
};
document.addEventListener('click',e=>{ const p=document.getElementById('notif-pop'); if(p&&!e.target.closest('.bell-wrap')) p.classList.remove('show'); });

// ── history / followers ──
function logHist(ins,action,extra={}){ ins.history=ins.history||[]; ins.history.push({at:nowISO(),by:ME.id,action,...extra}); }
function historyHtml(ins){
  const h=ins.history||[]; if(!h.length) return '';
  const lbl={assign:'Giao việc',reassign:'Giao lại',submit:'Nộp phiếu',approve:'Duyệt',reject:'Trả lại'};
  return `<div class="section-title" style="margin-top:18px">Lịch sử</div><div class="tl">${h.slice().reverse().map(e=>`<div class="tl-ev"><b>${esc(lbl[e.action]||e.action)}</b> · ${esc(getUser(e.by).name)} · ${fmtDate(e.at)} ${new Date(e.at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}
    ${e.from?`<div class="tl-sub">${esc(getUser(e.from).name)} → ${esc(getUser(e.to).name)}</div>`:e.to?`<div class="tl-sub">→ ${esc(getUser(e.to).name)}</div>`:''}
    ${e.reason?`<div class="tl-sub">Lý do: ${esc(e.reason)}</div>`:''}</div>`).join('')}</div>`;
}
function folTarget(kind,id){ return kind==='ncr'?DB.ncrs.find(x=>x.id===id):gi(id); }
function followersHtml(kind,id,list){
  list=list||[];
  const me=list.includes(ME.id);
  // Pentest PT-07: only Lead/Admin add other people (it grants them read access); others may follow themselves.
  const opts=USERS.filter(u=>!list.includes(u.id)&&(can('assign')||u.id===ME.id)).map(u=>`<option value="${esc(u.id)}">${esc(u.name)} (${roleLabel(u.role)})</option>`).join('');
  const names=list.map(uid=>getUser(uid).name).join(', ');
  return `<div class="fol-box">
    <span class="fol-l">Người theo dõi</span>
    <div class="fol-av" title="${esc(names)}">${list.slice(0,5).map(uid=>`<span>${avatarHtml(uid,26)}</span>`).join('')}${list.length>5?`<span class="fol-more">+${list.length-5}</span>`:''}${list.length?'':'<span class="fol-none">Chưa có</span>'}</div>
    ${opts?`<label class="fol-add" title="Thêm người theo dõi"><span aria-hidden="true">+</span><select aria-label="Thêm người theo dõi" onchange="addFollower('${kind}','${id}',this.value)"><option value="">Thêm người theo dõi…</option>${opts}</select></label>`:''}
  </div>`;
}
function reopenObj(k,id){ k==='ncr'?showNCRDetail(id):showInspDetail(id); }
window.toggleFollow=(k,id)=>{ const o=folTarget(k,id); o.followers=o.followers||[]; const i=o.followers.indexOf(ME.id);
  if(i>=0) o.followers.splice(i,1); else o.followers.push(ME.id);
  saveDB(); toast(i>=0?'Đã bỏ theo dõi':'Đã theo dõi','success'); reopenObj(k,id); };
window.addFollower=(k,id,uid)=>{ if(!uid) return; const o=folTarget(k,id); o.followers=o.followers||[];
  if(!o.followers.includes(uid)) o.followers.push(uid);
  notify([uid],`${ME.name} đã thêm bạn theo dõi ${id}`,{kind:k,id});
  notify([o.assignedTo,o.createdBy,o.owner,...o.followers].filter(x=>x&&x!==uid),(uid===ME.id?`${ME.name} đã theo dõi ${id}`:`${ME.name} đã thêm ${getUser(uid).name} theo dõi ${id}`),{kind:k,id});
  saveDB(); if(window.innerWidth>640) toast(`Đã thêm ${getUser(uid).name}`,'success'); reopenObj(k,id); if(typeof updateBell==='function') updateBell(); };

function refreshAll(){
  const re=window._lastPanel;
  renderSidebar();
  if(!document.querySelector('.insp-footer')) navigate(CURRENT_PAGE);
  if(re) re();
}
const _closePanel0=closePanel;
window.closePanel=function(){ _closePanel0(); window._lastPanel=null; };
const _renderSidebar0=renderSidebar;
window.renderSidebar=function(){ _renderSidebar0(); updateBell(); };

// ── reassign ──
window.openReassign=function(id){
  const ins=gi(id);
  const opts=USERS.filter(u=>u.role==='qc').map(u=>{
    const load=DB.inspections.filter(i=>i.assignedTo===u.id&&['pending','draft'].includes(i.status)).length;
    return `<option value="${esc(u.id)}" ${u.id===ins.assignedTo?'selected':''}>${esc(u.name)}${u.id===ins.assignedTo?' (hiện tại)':''} — ${load} việc</option>`;
  }).join('');
  openModal(`<div class="modal-title">Giao lại ${id}</div>
    <div class="modal-sub">${typeChipText(ins.type)} · ${esc(ins.poId)} · đang giao cho ${esc(getUser(ins.assignedTo).name)}</div>
    <div class="form-group"><label class="form-label">Giao cho *</label><select class="form-select" id="ra-qc">${opts}</select></div>
    <div class="form-group"><label class="form-label">Hạn mới *</label><input type="date" class="form-input" id="ra-due" value="${esc((ins.dueDate||'').slice(0,10))}"></div>
    <div class="form-group"><label class="form-label">Lý do *</label><textarea class="form-textarea" id="ra-reason" placeholder="VD: D.Ly đang quá tải, chuyển cho Văn Sử"></textarea></div>
    <div class="modal-footer"><button class="btn btn-outline" onclick="closeModal()">Hủy</button><button class="btn btn-primary" onclick="submitReassign('${id}')">Giao lại →</button></div>`);
};
window.submitReassign=function(id){
  const ins=gi(id);
  const to=document.getElementById('ra-qc').value, due=document.getElementById('ra-due').value;
  const reason=document.getElementById('ra-reason').value.trim();
  if(!reason){ toast('Nhập lý do giao lại','error'); return; }
  if(!due){ toast('Chọn hạn mới','error'); return; }
  const from=ins.assignedTo;
  if(to===from && due===(ins.dueDate||'').slice(0,10)){ toast('Chưa thay đổi người hoặc hạn','error'); return; }
  ins.assignedTo=to; ins.dueDate=due;
  logHist(ins,'reassign',{from,to,reason});
  notify([from,to,ins.createdBy,...(ins.followers||[])],`${ME.name} giao lại ${id}: ${getUser(from).name} → ${getUser(to).name}`,{kind:'insp',id});
  saveDB(); closeModal(); toast(`Đã giao lại cho ${getUser(to).name}`,'success'); refreshAll();
};

// ── wraps: create / submit / approve / reject ──
const _submitCreateInsp0=submitCreateInsp;
window.submitCreateInsp=function(...a){
  if(!can('assign')){ toast('Bạn không có quyền tạo/giao phiếu','error'); return; }
  const n0=DB.inspections.length;
  _submitCreateInsp0(...a);
  if(DB.inspections.length>n0){
    const ins=DB.inspections[DB.inspections.length-1];
    ensureDB(); logHist(ins,'assign',{to:ins.assignedTo});
    notify([ins.assignedTo],`${ME.name} giao ${ins.id} (${ins.poId}) cho bạn`,{kind:'insp',id:ins.id});
    saveDB(); updateBell();
  }
};
[['doSubmitInsp','submit','đã nộp phiếu'],['quickApprove','approve','đã duyệt phiếu'],['approveException','approve','đã duyệt (ngoại lệ) phiếu'],['submitReject','reject','đã trả lại phiếu']].forEach(([fn,act,txt])=>{
  const orig=window[fn];
  window[fn]=function(id,...a){
    const ins=gi(id), before=ins&&ins.status;
    const r=orig.call(this,id,...a);
    if(ins && ins.status!==before){
      logHist(ins,act,act==='reject'?{reason:ins.rejectReason}:(act==='submit'&&INC_REASON)?{reason:INC_REASON}:{});
      const leads=act==='submit'?USERS.filter(u=>u.role==='lead').map(u=>u.id):[];
      notify(inspTargets(ins).concat(leads),`${ME.name} ${txt} ${id} (${ins.poId})`,{kind:'insp',id});
      saveDB(); updateBell();
    }
    return r;
  };
});
const _createNCRFromItem0=window.createNCRFromItem;
window.createNCRFromItem=function(id,idx){
  const n0=DB.ncrs.length;
  _createNCRFromItem0(id,idx);
  if(DB.ncrs.length>n0){
    const n=DB.ncrs[DB.ncrs.length-1], it=gi(id).checklistItems[idx];
    n.photos=(it.photos||[]).slice(); n.followers=[];
    notify(ncrTargets(n).concat(USERS.filter(u=>u.role==='lead').map(u=>u.id)),`${ME.name} tạo ${n.id} (${n.poId}): ${n.checkpointLabel}`,{kind:'ncr',id:n.id});
    saveDB(); updateBell();
  }
};
const _updateNCRStatus0=updateNCRStatus;
window.updateNCRStatus=function(id){
  const n=DB.ncrs.find(x=>x.id===id), before=n&&n.status;
  _updateNCRStatus0(id);
  if(n && n.status!==before){
    notify(ncrTargets(n),`${ME.name} chuyển ${id} → ${{open:'Đang mở','in-progress':'Đang xử lý',closed:'Đã đóng'}[n.status]}`,{kind:'ncr',id});
    saveDB(); updateBell();
  }
};

// ── submit validation: FAIL needs photo ──
const _submitInsp0=submitInsp;
window.submitInsp=function(id){
  const ins=gi(id);
  if(ins.type==='PHL'){
    if(!collectPhotos(ins).length){ toast('Báo cáo ảnh cần ít nhất 1 ảnh','error'); return; }
    return doSubmitInsp(id);
  }
  const fails=(ins.checklistItems||[]).filter(i=>i.result==='fail');
  if(fails.length && !collectPhotos(ins).length){ toast(`Có ${fails.length} tiêu chí KHÔNG ĐẠT — cần ít nhất 1 ảnh bằng chứng`,'error'); return; }
  return _submitInsp0(id);
};

// ── inspection form: photos + photo log ──
const _renderInspForm0=renderInspForm;
window.renderInspForm=function(id){
  const ins=gi(id); if(!ins) return;
  if(ins.type==='PHL') return renderPhotoLogForm(id);
  _renderInspForm0(id);
  ins.photos=ins.photos||[];
  ins.checklistItems.forEach((it,idx)=>{
    const cc=document.getElementById('cc-'+idx); if(!cc) return;
    const n=(it.photos||[]).length;
    cc.insertAdjacentHTML('beforeend',`<div style="display:flex;align-items:center;gap:8px;margin-top:8px">
      <button class="btn btn-outline btn-sm" onclick="addItemPhotos('${id}',${idx})">📷 Chụp / tải ảnh${n?` (${n})`:''}</button>
      ${it.result==='fail'&&!n?'<span style="font-size:11px;color:var(--fail)">Nên chụp ảnh lỗi làm bằng chứng</span>':''}
    </div>${thumbsHtml(it.photos,j=>`delItemPhoto('${id}',${idx},${j})`)}`);
  });
  const wrap=document.querySelector('#page-content > div');
  if(wrap) wrap.insertAdjacentHTML('beforeend',`<div class="card"><div class="check-label">📷 Ảnh hiện trường</div>
    <div style="font-size:12px;color:var(--muted);margin-bottom:8px">Ảnh tổng quan lô hàng, mẫu PPS, nhãn, kiện…</div>
    <button class="btn btn-outline btn-sm" onclick="addInspPhotos('${id}')">📷 Chụp / tải ảnh</button>
    ${thumbsHtml(ins.photos,j=>`delInspPhoto('${id}',${j})`)}</div>`);
};
function renderPhotoLogForm(id){
  const ins=gi(id);
  if(!ins.stages){ ins.stages=PHL_STAGES.map(name=>({name,date:'',photos:[],desc:'',issue:'',fix:''})); }
  const done=ins.stages.filter(s=>s.photos.length||s.desc).length;
  document.getElementById('page-title').textContent=`${typeName("PHL")} · ${ins.poId}`;document.getElementById('page-sub').textContent='Báo cáo ảnh theo công đoạn';
  document.getElementById('header-actions').innerHTML=`<span style="font-size:13px;color:var(--muted)"><strong style="color:var(--text)">${done}/${esc(ins.stages.length)}</strong> công đoạn</span>`;
  // Desktop: mỗi công đoạn một hàng — trái: số, tên, ngày, ảnh; phải: Mô tả · Vấn đề · Cách xử lý cạnh nhau.
  const cards=ins.stages.map((s,k)=>{const ok=s.photos.length||s.desc;return `<section class="phl-st ${ok?'ok':''}">
    <div class="phl-side">
      <div class="phl-h"><span class="phl-n">${k+1}</span><b>${esc(s.name)}</b></div>
      <label class="form-label" for="phl-d-${k}">Ngày</label>
      <input id="phl-d-${k}" type="date" class="form-input" value="${esc(s.date)}" onchange="setStage('${id}',${k},'date',this.value)">
      <button class="btn btn-outline btn-sm phl-cam" onclick="addStagePhotos('${id}',${k})">📷 Ảnh công đoạn${s.photos.length?` (${esc(s.photos.length)})`:''}</button>
      ${thumbsHtml(s.photos,j=>`delStagePhoto('${id}',${k},${j})`)}
    </div>
    <div class="phl-fields">
      <div><label class="form-label" for="phl-m-${k}">Mô tả</label><textarea id="phl-m-${k}" class="form-textarea" rows="4" placeholder="Đã làm gì, kết quả ra sao" oninput="setStage('${id}',${k},'desc',this.value)">${esc(s.desc)}</textarea></div>
      <div><label class="form-label" for="phl-i-${k}">Vấn đề</label><textarea id="phl-i-${k}" class="form-textarea" rows="4" placeholder="Lỗi / bất thường (nếu có)" oninput="setStage('${id}',${k},'issue',this.value)">${esc(s.issue)}</textarea></div>
      <div><label class="form-label" for="phl-f-${k}">Cách xử lý</label><textarea id="phl-f-${k}" class="form-textarea" rows="4" placeholder="Đã / sẽ xử lý thế nào" oninput="setStage('${id}',${k},'fix',this.value)">${esc(s.fix)}</textarea></div>
    </div>
  </section>`;}).join('');
  document.getElementById('page-content').innerHTML=`<div class="phl-wrap">
    <div class="card m-hide2" style="font-size:13px;color:var(--muted)">Báo cáo ảnh theo công đoạn cho hàng mẫu door/frame (khung, cửa, mặt hộc). Mỗi công đoạn ghi ngày, ảnh, mô tả, vấn đề và cách xử lý.</div>${cards}</div>
    <div class="insp-footer"><div class="insp-progress"><strong>${done}/${esc(ins.stages.length)}</strong> công đoạn đã ghi nhận</div>
    <div style="display:flex;gap:8px"><button class="btn btn-outline" onclick="saveDraft('${id}')">Lưu nháp</button><button class="btn btn-primary" onclick="submitInsp('${id}')">Nộp báo cáo →</button></div></div>`;
}
function stagesReadHtml(ins){
  return `<div class="section-title" style="margin-top:16px">Công đoạn</div>`+ins.stages.map((s,k)=>`<div class="review-item" style="display:block">
    <div class="ri-label"><b>${k+1}. ${esc(s.name)}</b> <span style="color:var(--muted);font-size:11px">${s.date?fmtDate(s.date)+' · ':''}${esc(s.photos.length)} ảnh</span></div>
    ${s.desc?`<div class="ri-note">Mô tả: ${esc(s.desc)}</div>`:''}
    ${s.issue?`<div class="ri-note" style="color:var(--fail)">Vấn đề: ${esc(s.issue)}</div>`:''}
    ${s.fix?`<div class="ri-note">Xử lý: ${esc(s.fix)}</div>`:''}</div>`).join('');
}

// ── detail panels ──
const _showInspDetail0=showInspDetail;
window.showInspDetail=function(id){
  _showInspDetail0(id);
  const ins=gi(id); if(!ins) return;
  window._lastPanel=()=>showInspDetail(id);
  const body=document.getElementById('sp-body');
  const canRA=can('assign')&&['pending','draft'].includes(ins.status);
  body.insertAdjacentHTML('afterbegin',`${followersHtml('insp',id,ins.followers)}
    ${canRA?`<div style="margin-bottom:12px;display:flex;align-items:center;gap:8px"><button class="btn btn-outline btn-sm" onclick="openReassign('${id}')">⇄ Giao lại</button><span style="font-size:12px;color:var(--muted)">Đang giao: ${esc(getUser(ins.assignedTo).name)} · Hạn ${fmtDate(ins.dueDate)}</span></div>`:''}`);
  const ph=collectPhotos(ins);
  let extra=ins.stages?stagesReadHtml(ins):'';
  extra+=`<div class="section-title" style="margin-top:18px">Hình ảnh (${esc(ph.length)})</div>`+(ph.length
    ?`<div class="thumbs">${ph.map(p=>`<div class="thumb-wrap" title="${esc(p.label)}"><img class="thumb" src="${thumbUrl(p.url)}" loading="lazy" data-u="${esc(p.url)}" onclick="viewPhoto(this.dataset.u)"><div class="thumb-cap">${esc(p.label)}</div></div>`).join('')}</div>`
    :'<div style="font-size:12px;color:var(--muted)">Chưa có ảnh</div>');
  extra+=historyHtml(ins);
  body.insertAdjacentHTML('beforeend',extra);
};
const _showNCRDetail0=showNCRDetail;
window.showNCRDetail=function(id){
  _showNCRDetail0(id);
  const n=DB.ncrs.find(x=>x.id===id); if(!n) return;
  window._lastPanel=()=>showNCRDetail(id);
  const body=document.getElementById('sp-body'), can=ME.role!=='mer', ph=n.photos||[];
  body.insertAdjacentHTML('afterbegin',followersHtml('ncr',id,n.followers));
  body.insertAdjacentHTML('beforeend',`<div class="section-title" style="margin-top:18px">Ảnh bằng chứng (${esc(ph.length)})</div>
    ${thumbsHtml(ph,can?j=>`delNcrPhoto('${id}',${j})`:null)}
    ${can?`<button class="btn btn-outline btn-sm" style="margin-top:8px" onclick="addNcrPhotos('${id}')">📷 Thêm ảnh</button>`:''}`);
};
const _showLoadDetail0=window.showLoadDetail;
window.showLoadDetail=function(id){
  _showLoadDetail0(id);
  const l=DB.loads.find(x=>x.id===id); if(!l) return;
  window._lastPanel=()=>showLoadDetail(id);
  document.querySelectorAll('#sp-body .review-item').forEach((el,idx)=>{
    const it=l.checklistItems[idx]; if(!it) return;
    const n=(it.photos||[]).length;
    el.style.flexWrap='wrap';
    el.insertAdjacentHTML('beforeend',`<div style="flex-basis:100%">${thumbsHtml(it.photos,j=>`delLoadPhoto('${id}',${idx},${j})`)}
      ${loadEditable(l)?`<button class="btn btn-outline btn-sm" style="margin-top:6px" onclick="addLoadPhotos('${esc(id)}',${idx})">📷 Ảnh${n?` (${n})`:''}</button>`:''}</div>`);
  });
};

// ── staff board: click QC → tasks + reassign ──
const _renderStaff0=renderStaff;
window.renderStaff=function(){
  _renderStaff0();
  if(!can('assign')) return;
  document.querySelectorAll('.staff-tbl tr[data-uid]').forEach(c=>{ c.style.cursor='pointer'; c.title='Xem & điều chuyển việc'; c.onclick=()=>showStaffTasks(c.dataset.uid); });
  // header-actions is set by setPage() in _renderStaff0 (admin: "+ Thêm tài khoản"); do not clear it here.
};
window.showStaffTasks=function(uid){
  const u=getUser(uid);
  const tasks=DB.inspections.filter(i=>i.assignedTo===uid&&['pending','draft','rejected','submitted'].includes(i.status));
  openPanel(`Việc của ${esc(u.name)}`,`<div style="font-size:12px;color:var(--muted);margin-bottom:12px">${esc(tasks.length)} việc đang mở</div>
    ${tasks.map(ins=>{
      const dl=daysLeft(ins.dueDate), po=getPO(ins.poId), can=['pending','draft'].includes(ins.status);
      return `<div class="card" style="cursor:pointer" onclick="showInspDetail('${esc(ins.id)}')">
        <div style="display:flex;align-items:center;gap:10px">${typeChip(ins.type)}
          <div style="flex:1"><div style="font-weight:600">${esc(ins.id)} · ${esc(ins.poId)}</div>
            <div style="font-size:12px;color:var(--muted)">${esc(po.product)}</div>
            <div style="font-size:12px;margin-top:2px;color:${dl<0?'var(--fail)':'var(--muted)'}">${dl<0?`Quá hạn ${-dl} ngày`:`Hạn ${fmtDate(ins.dueDate)} · ${dLeft(dl)}`}</div></div>
          ${statusBadge(ins.status)}</div>
        ${can?`<div style="margin-top:8px;text-align:right"><button class="btn btn-outline btn-sm" onclick="event.stopPropagation();openReassign('${esc(ins.id)}')">⇄ Giao lại</button></div>`:''}
      </div>`;
    }).join('')||'<div class="empty-state"><p>Không có việc</p></div>'}`);
  window._lastPanel=()=>showStaffTasks(uid);
};

// ── ship block ──
function shipState(poId){
  const open=DB.ncrs.filter(n=>n.poId===poId&&n.status!=='closed');
  if(!open.length) return {s:'ok',open};
  return {s:DB.shipExceptions[poId]?'exception':'blocked',open};
}
function shipBadge(poId){
  const st=shipState(poId).s;
  if(st==='blocked') return '<span class="badge fail">⛔ Chưa được xuất hàng</span>';
  if(st==='exception') return '<span class="badge pending">⚡ Xuất ngoại lệ</span>';
  return DB.inspections.some(i=>i.poId===poId&&i.status==='approved')?'<span class="badge pass">Được xuất</span>':'<span style="color:var(--muted)">—</span>';
}
// UX-4: lọc nhanh theo trạng thái + tìm PO
const PO_F={st:'all',q:'',t:''};
function poState(po){
  const insps=DB.inspections.filter(i=>insPOIds(i).includes(po.id));
  if(DB.ncrs.some(n=>n.poId===po.id&&n.status!=='closed')||insps.some(i=>i.status==='rejected')) return 'issue';
  if(!insps.length) return 'none';
  return insps.every(i=>i.status==='approved')?'done':'progress';
}
function setPOFilter(st){ PO_F.st=st; renderPOs(); }
function setPOType(t){ PO_F.t=t; renderPOs(); }
function searchPOs(q){ PO_F.q=q; renderPOs(); const el=document.getElementById('po-q'); if(el){ el.focus(); el.setSelectionRange(q.length,q.length); } }
window.renderPOs=function(){
  const assign=can('assign');
  const all=visPOs(), st=Object.fromEntries(all.map(p=>[p.id,poState(p)]));
  const q=PO_F.q.trim().toLowerCase();
  const typesOf=po=>[...new Set(DB.inspections.filter(i=>insPOIds(i).includes(po.id)).map(i=>i.type))];
  const list=all.filter(po=>(PO_F.st==='all'||st[po.id]===PO_F.st)&&(!PO_F.t||typesOf(po).includes(PO_F.t))
    &&(!q||[po.id,po.product,po.factory,po.buyer,...typesOf(po).map(typeName)].join(' ').toLowerCase().includes(q)));
  const usedT=[...new Set(all.flatMap(typesOf))];
  const tSel=usedT.length?`<select class="form-select po-type" aria-label="Lọc theo loại phiếu" onchange="setPOType(this.value)"><option value="">Mọi loại phiếu</option>${usedT.map(t=>`<option value="${esc(t)}" ${PO_F.t===t?'selected':''}>${esc(typeName(t))} (${esc(all.filter(p=>typesOf(p).includes(t)).length)})</option>`).join('')}</select>`:'';
  const CH=[['all','Tất cả'],['issue','Có vấn đề'],['none','Chưa có phiếu'],['progress','Đang kiểm'],['done','Hoàn tất']];
  const cnt=k=>k==='all'?all.length:all.filter(p=>st[p.id]===k).length;
  const bar=all.length>3?`<div class="po-filter"><input class="form-input" id="po-q" type="search" placeholder="Tìm PO, sản phẩm, nhà máy, loại phiếu…" aria-label="Tìm PO" value="${esc(PO_F.q)}" oninput="searchPOs(this.value)">${tSel}
    <div class="po-chips" role="tablist">${CH.map(([k,l])=>`<button type="button" role="tab" aria-selected="${PO_F.st===k}" class="po-chip ${PO_F.st===k?'on':''}" onclick="setPOFilter('${k}')">${l} <span>${cnt(k)}</span></button>`).join('')}</div></div>`:'';
  const rows=list.map(po=>{
    const insps=DB.inspections.filter(i=>insPOIds(i).includes(po.id)), dl=daysLeft(po.etd);
    const etdColor=dl<7?'var(--fail)':dl<14?'var(--warn)':'var(--pass)';
    return `<tr onclick="showPODetail('${esc(po.id)}')">
      <td><strong>${esc(po.id)}</strong></td><td data-label="Sản phẩm">${esc(po.product)}</td><td data-label="Nhà máy">${esc(po.factory)}</td><td data-label="Người mua">${esc(po.buyer)}</td>
      <td data-label="ETD"><span style="color:${etdColor};font-weight:600">${fmtDate(po.etd)}</span><span style="font-size:11px;color:var(--muted)"> · ${dLeft(dl)}</span></td>
      <td data-label="Loại phiếu" class="po-types">${[...new Set(insps.map(i=>i.type))].map(t=>typeChip(t)).join(' ')||'<span style="color:var(--muted)">—</span>'}</td>
      <td data-label="Phiếu KT">${esc(insps.length)} phiếu</td><td data-label="Xuất hàng">${shipBadge(po.id)}</td>
      ${assign?`<td class="rt-act"><button class="btn btn-primary btn-sm" onclick="event.stopPropagation();openCreateInsp('${esc(po.id)}')">+ Tạo kiểm tra</button></td>`:'<td data-label="Hành động" style="color:var(--muted)">—</td>'}
    </tr>`;
  }).join('')||`<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:24px">${all.length?'Không có PO khớp bộ lọc':ME.role==='mer'?'Chưa có PO nào bạn theo dõi':ME.role==='qc'?'Chưa có PO nào được giao cho bạn':'Chưa có PO — PO sẽ tự về từ Base, hoặc bấm “+ Tạo PO” để nhập tay'}</td></tr>`;
  setPage('Purchase Orders',`${bar}<div class="tbl-wrap"><table class="rt">
    <thead><tr><th>PO#</th><th>Sản phẩm</th><th>Nhà máy</th><th>Người mua</th><th>ETD</th><th>Loại phiếu</th><th>Phiếu KT</th><th>Xuất hàng</th><th>Hành động</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`,`${scopeTag()} ${assign?`<button class="btn btn-outline" onclick="openCreatePO()">+ Tạo PO</button> <button class="btn btn-primary" onclick="openCreateInsp(null)">+ Tạo phiếu kiểm tra</button>`:''}`);
};
/* PO lines table: base columns + every extra attribute column sent by the PO source (merged detail tables). */
function poLinesTable(po){
  const L=po.lines||[];const cols=[];L.forEach(l=>(l.attrs||[]).forEach(a=>{if(!cols.includes(a.label))cols.push(a.label)}));
  const val=(l,c)=>{const a=(l.attrs||[]).find(x=>x.label===c);return a?esc(a.value):''};
  return `<table><thead><tr><th>#</th><th>Item code</th><th>Product name</th><th style="text-align:right">Quantity</th>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${L.map(l=>`<tr><td>${esc(l.no)}</td><td><strong>${esc(l.code)}</strong></td><td>${esc(l.name)}</td><td style="text-align:right;white-space:nowrap">${(+l.qty).toLocaleString('vi-VN')} ${esc(l.unit||'')}</td>${cols.map(c=>`<td>${val(l,c)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${4+cols.length}" style="text-align:center;color:var(--muted);padding:20px">Chưa có PO line</td></tr>`}</tbody></table>`;
}
/* All custom fields of the PO as sent by the source (Base Service); reference fields expand to their sub-fields. */
function poCustomFields(po,dl){
  let F=po.customFields||[];if(!F.length)return '';
  F=F.filter(f=>f.label!=='Số PO');
  return `<details class="pd-lines pd-cf" open><summary class="section-title pd-sum">Thông tin PO (${esc(F.length)} trường)</summary>
    <div class="pd-cfg">${F.map(f=>`<div class="info-row pd-cfi"><div class="info-label">${esc(f.label)}</div>${/delivery date|ngày giao|^etd$/i.test(f.label)&&po.etd&&typeof dl==='number'?`<div class="info-value" style="color:${dl<0?'var(--fail)':'var(--text)'};font-weight:600">${esc(f.value)} (${dl<0?`quá hạn ${-dl} ngày`:dLeft(dl)})</div>`:`<div class="info-value">${f.value?esc(f.value):'<span style="color:var(--muted)">—</span>'}</div>`}${(f.details||[]).length?`<details class="pd-cfd"><summary>Chi tiết (${esc(f.details.length)})</summary><dl>${f.details.map(d=>`<dt>${esc(d.label)}</dt><dd>${esc(d.value)}</dd>`).join('')}</dl></details>`:''}</div>`).join('')}</div>
  </details>`;
}
window.showPODetail=function(poId){
  const po=getPO(poId), insps=DB.inspections.filter(i=>i.poId===poId), dl=daysLeft(po.etd);
  const lead=can('assign'), st=shipState(poId), ex=DB.shipExceptions[poId];
  const ship=st.s==='blocked'?`<div class="ncr-warn"><span class="warn-icon">⛔</span><div class="warn-text"><strong>Chưa được xuất hàng — còn ${esc(st.open.length)} NCR mở</strong>
      ${st.open.map(n=>`${esc(n.id)}: ${esc(n.checkpointLabel)}`).join('<br>')}
      ${lead?`<div style="margin-top:8px"><button class="btn btn-warn btn-sm" onclick="openShipException('${poId}')">⚡ Duyệt ngoại lệ xuất hàng</button></div>`:''}</div></div>`
    :st.s==='exception'?`<div class="ncr-warn"><span class="warn-icon">⚡</span><div class="warn-text"><strong>Xuất hàng theo ngoại lệ</strong>${esc(getUser(ex.by).name)} · ${fmtDate(ex.at)}<br>Lý do: ${esc(ex.reason)}</div></div>`:'';
  const rows=insps.map(ins=>{
    const pc=passCount(ins.checklistItems), canRA=lead&&['pending','draft'].includes(ins.status);
    return `<tr onclick="showInspDetail('${esc(ins.id)}')">
      <td><strong>${esc(ins.id)}</strong></td><td data-label="Loại">${typeChip(ins.type)}</td><td data-label="QC" style="white-space:nowrap">${esc(getUser(ins.assignedTo).name)}</td>
      <td data-label="Hạn">${fmtDate(ins.dueDate)}</td><td data-label="Đạt">${pc.total?`${esc(pc.pass)}/${esc(pc.total)}`:'—'}</td><td data-label="Trạng thái">${statusBadge(ins.status)}</td>
      <td class="rt-act">${canRA?`<button class="btn btn-outline btn-sm" onclick="event.stopPropagation();openReassign('${esc(ins.id)}')">⇄ Giao lại</button>`:'<button class="btn btn-outline btn-sm" onclick="event.stopPropagation();showInspDetail(\''+ins.id+'\')">Xem</button>'}</td>
    </tr>`;
  }).join('')||'<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">Chưa có phiếu</td></tr>';
  const L=po.lines||[];const SL={pending:'Chờ bắt đầu',draft:'Bản nháp',submitted:'Chờ duyệt',approved:'Đã duyệt',rejected:'Bị trả lại'},TN={pending:'warn',draft:'neutral',submitted:'info',approved:'ok',rejected:'danger'};
  const chev='<svg class="ml-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  const mSum=`<div class="pd-m"><div class="pd-prod">${esc(po.product)}</div><div class="pd-meta">${esc(po.factory)} · ${esc(po.buyer)}</div><div class="pd-etd ${dl<7?'bad':''}">ETD ${fmtDate(po.etd)} · ${dl<0?`quá hạn ${-dl} ngày`:dLeft(dl)}</div></div>`;
  const mLines=`<div class="pd-m pd-card">${L.map(l=>`<div class="pd-l"><div class="pd-lt"><b>${esc(l.code)}</b><span>${(+l.qty).toLocaleString('vi-VN')} ${esc(l.unit||'')}</span></div><div class="pd-ln">${esc(l.name)}</div>${(l.attrs||[]).length?`<div class="pd-la">${l.attrs.map(a=>`<span><i>${esc(a.label)}:</i> ${esc(a.value)}</span>`).join('')}</div>`:''}</div>`).join('')||'<div class="pd-l pd-e">Chưa có PO line</div>'}</div>`;
  const mHist=`<div class="pd-m pd-card">${insps.map(ins=>{const pc=passCount(ins.checklistItems),canRA=lead&&['pending','draft'].includes(ins.status);return `<button type="button" class="ml-row" onclick="showInspDetail('${esc(ins.id)}')"><span class="ml-lead t-col" style="${typeVar(ins.type)}">${esc((typeInfo(ins.type).name||"?").trim().charAt(0).toUpperCase())}</span><span class="ml-body"><span class="ml-t"><span class="ml-tt">${esc(ins.id)}</span><span class="ml-pill t-${TN[ins.status]||'neutral'}">${esc(SL[ins.status]||ins.status)}</span></span><span class="ml-meta">${esc(getUser(ins.assignedTo).name)} · Hạn ${fmtDate(ins.dueDate)}${pc.total?` · ${esc(pc.pass)}/${esc(pc.total)}`:''}</span></span><span class="ml-trail">${canRA?`<span class="pd-ra" role="button" onclick="event.stopPropagation();openReassign('${esc(ins.id)}')">⇄ Giao lại</span>`:''}${chev}</span></button>`;}).join('')||'<div class="pd-l pd-e">Chưa có phiếu</div>'}</div>`;
  const hasCF=(po.customFields||[]).length>0;
  openPanel(po.id,`${ship}${hasCF?'':mSum}
    ${hasCF?poCustomFields(po,dl):`    <div class="pd-d" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px">
      <div class="info-row" style="display:block"><div class="info-label">Sản phẩm</div><div class="info-value">${esc(po.product)}</div></div>
      <div class="info-row" style="display:block"><div class="info-label">Nhà máy</div><div class="info-value">${esc(po.factory)}</div></div>
      <div class="info-row" style="display:block"><div class="info-label">Người mua</div><div class="info-value">${esc(po.buyer)}</div></div>
      <div class="info-row" style="display:block"><div class="info-label">ETD</div><div class="info-value" style="color:${dl<7?'var(--fail)':'var(--text)'}">${fmtDate(po.etd)} (${dLeft(dl)})</div></div>
    </div>`}
    <details class="pd-lines" ${(()=>{let v=null;try{v=localStorage.getItem('vhg-pdlines-open')}catch(e){}return (v===null?innerWidth>640:v==='1')?'open':''})()} ontoggle="rememberOpen(this,'vhg-pdlines-open')"><summary class="section-title pd-sum">PO Lines (${(po.lines||[]).length} dòng · ${(po.qty||0).toLocaleString('vi-VN')} tổng)</summary>
    ${mLines}<div class="tbl-wrap pd-d" style="margin-bottom:20px">
      ${poLinesTable(po)}
    </div></details>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <div class="section-title" style="margin:0">Lịch sử kiểm tra</div>
      ${lead?`<button class="btn btn-primary btn-sm" onclick="openCreateInspFromPO('${poId}')">+ Tạo phiếu</button>`:''}
    </div>
    ${mHist}<div class="tbl-wrap pd-d"><table class="rt"><thead><tr><th>Mã</th><th>Loại</th><th>QC</th><th>Hạn</th><th>Đạt</th><th>TT</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`);
  if(po.sourceUrl&&/^https:\/\//.test(po.sourceUrl)){const t=document.getElementById('sp-title');t.insertAdjacentHTML('beforeend',` <a class="btn btn-outline btn-sm" style="margin-left:10px;vertical-align:middle" href="${esc(po.sourceUrl)}" target="_blank" rel="noopener noreferrer">Mở trên Base ↗</a>`);}
  window._lastPanel=()=>showPODetail(poId);
};
window.openShipException=function(poId){
  openModal(`<div class="modal-title">Duyệt ngoại lệ xuất hàng</div>
    <div class="modal-sub">${esc(poId)} còn NCR mở. Ghi rõ lý do và phạm vi ngoại lệ.</div>
    <div class="form-group"><label class="form-label">Lý do *</label><textarea class="form-textarea" id="se-reason" placeholder="VD: Khách đồng ý nhận hàng, NCR xử lý tại kho khách"></textarea></div>
    <div class="modal-footer"><button class="btn btn-outline" onclick="closeModal()">Hủy</button><button class="btn btn-warn" onclick="submitShipException('${poId}')">⚡ Duyệt ngoại lệ</button></div>`);
};
window.submitShipException=function(poId){
  const r=document.getElementById('se-reason').value.trim();
  if(!r){ toast('Nhập lý do','error'); return; }
  DB.shipExceptions[poId]={by:ME.id,at:nowISO(),reason:r};
  notify(USERS.filter(u=>u.role==='mer').map(u=>u.id),`${ME.name} duyệt ngoại lệ xuất hàng ${poId}`,{kind:'po',id:poId});
  saveDB(); closeModal(); toast('Đã duyệt ngoại lệ xuất hàng','success'); refreshAll();
};

// ── merchandiser photos: real uploads ──
const _renderPhotos0=renderPhotos;
window.renderPhotos=function(poFilter){
  const all=[];
  const vis=new Set(visInspections().map(i=>i.id)), vpo=new Set(visPOs().map(p=>p.id));
  DB.inspections.filter(i=>vis.has(i.id)&&['submitted','approved'].includes(i.status)).forEach(ins=>
    collectPhotos(ins).forEach(p=>all.push({...p,poId:ins.poId,src:`${typeChipText(ins.type)} · ${ins.id}`})));
  visNCRs().forEach(n=>(n.photos||[]).forEach(p=>all.push({...p,poId:n.poId,label:'NCR · '+n.checkpointLabel,src:n.id})));
  (DB.loads||[]).filter(l=>vpo.has(l.poId)).forEach(l=>l.checklistItems.forEach(it=>(it.photos||[]).forEach(p=>all.push({...p,poId:l.poId,label:it.label,src:l.id}))));
  if(!all.length) return setPage('Hình ảnh QC','<div class="empty-state"><div class="es-icon">📷</div><p>Chưa có ảnh nào</p><p style="font-size:13px;color:var(--muted)">Ảnh QC chụp trong phiếu đã nộp, NCR và phiếu đóng container của các PO bạn theo dõi sẽ hiện ở đây.</p></div>');
  const f=poFilter||'', list=f?all.filter(p=>p.poId===f):all, pos=[...new Set(all.map(p=>p.poId))];
  setPage('Hình ảnh QC',`<div class="filter-bar"><select class="form-select" style="width:auto" onchange="renderPhotos(this.value)">
      <option value="">Tất cả PO (${esc(all.length)} ảnh)</option>${pos.map(p=>`<option ${p===f?'selected':''}>${p}</option>`).join('')}</select></div>
    <div class="photo-grid">${list.map(p=>`<div class="ph-card"><img src="${thumbUrl(p.url)}" loading="lazy" data-u="${esc(p.url)}" onclick="viewPhoto(this.dataset.u)">
      <div class="ph-cap"><b>${esc(p.poId)}</b> · ${esc(p.label)}<br><span>${esc(p.src)} · ${fmtDate(p.at)}</span></div></div>`).join('')}</div>`);
};

// ═══════════════ PHIẾU THEO MẪU KHÁCH HÀNG (PLY / WW / DIR / PIG / FIN) ═══════════════
const DOC_TYPES=['PLY','WW','DIR','PIG','FIN'];
Object.assign(TYPES,{
  WW:{code:'11A',name:'Hàng trắng hoàn thiện',doc:'F-QTQAQCT01-03',title:'PHIẾU KIỂM TRA CHẤT LƯỢNG HÀNG TRẮNG HOÀN THIỆN'},
  PLY:{code:'11B',name:'Plywood / Nguyên liệu',doc:'BM-VHGLF-02',title:'REPORT PLYWOOD 夹板检验报告'},
  DIR:{code:'11C',name:'Báo cáo kiểm trên Chuyền',doc:'Daily Inspection Report',title:'DURING INLINE REPORT / BÁO CÁO KIỂM TRÊN CHUYỀN'},
  PIG:{code:'11D',name:'Theo dõi mẫu màu Pigment',doc:'Sample Monitoring Report – Pigment',title:'SAMPLE MONITORING REPORT – PIGMENT / BÁO CÁO THEO DÕI MẪU MÀU PIGMENT'},
  FIN:{code:'11E',name:'Kiểm Final - Đóng gói',doc:'Đề xuất (chưa có mẫu KH)',title:'FINAL INSPECTION & PACKING REPORT / BÁO CÁO KIỂM FINAL – ĐÓNG GÓI'}
});
TYPES.LCR.name='Đóng container';TYPES.UVC.name='Theo dõi màu UV';TYPES.PHL.name='Báo cáo ảnh công đoạn';
TYPES.LCR.doc='Loading container report (Factory #116)';TYPES.UVC.doc='UV Tracking';TYPES.PHL.doc='Photo report hàng mẫu';
DOC_TYPES.forEach(k=>delete TYPE_TEMPLATE[k]);

const FACTORY_FULL={'WOODAXIS Cambodia':'CAMBODIAN WOODAXIS WOOD INDUSTRY CO., LTD.','WOODAXIS International':'WOODAXIS INTERNATIONAL (CAMBODIA) CO., LTD.',Woodaxis:'CAMBODIAN WOODAXIS WOOD INDUSTRY CO., LTD.',Rongpeng:'CAMBODIAN RONGPENG WOOD INDUSTRY CO., LTD.'};
const AQL_TABLE=[[8,'A',2],[15,'B',3],[25,'C',5],[50,'D',8],[90,'E',13],[150,'F',20],[280,'G',32],[500,'H',50],[1200,'J',80],[3200,'K',125],[1e9,'L',200]];
const aqlN=q=>{q=+q||0;if(!q)return '';return Math.min(q,AQL_TABLE.find(r=>q<=r[0])[2]);};
const ADH=['5B','4B','3B','2B','1B','0B'];
const PLY_SIZES=['4x8 (2440×1220)','4x6 (1830×1220)'];
const PLY_FACES=['D+','D','E','B'];
const PLY_UV=['Không lăn UV','Lăn UV mặt A (1 side)','Lăn UV mặt B','Lăn UV 2 mặt (2 side)'];
const PLY_REQ=[
  ['Material 材料','Core construction: 7 plies. Requirement: No delamination, no core voids, no dirt, no stains, no mold or insect damage. Mixed wood species are acceptable, but eucalyptus is not allowed. No core overlap or gaps.\n芯板结构：7层。要求：无分层、无芯板空洞、无污物、无污渍、无霉变或虫蛀。允许混合树种，但不得使用桉木。芯板无重叠或缝隙。'],
  ['Veneer 木皮','Birch veneer. No core exposure after veneering. No dents, scratches, pressure marks, bumps, blisters, bubbles, delamination, or veneer peeling. No signs of live insect infestation.\n桦木单板。贴面后无芯材外露。无凹痕、划痕、压痕、凸起、鼓包、气泡、分层或单板脱落现象。无活体昆虫侵害迹象'],
  ['Moisture 水分','Requirement: 8% - 10%   要求：8% - 10%']
];
const PLY_SECS=[['I','I. OVERALL INSPECTION 总观检验'],['II','II. MATERIAL / VENEER 材质/饰面'],['III','III. VERIFY AGAINST THE APPROVED PPS SAMPLE 对照已批准的PPS模板进行核对']];
const PLY_ITEMS=[
  {id:'dimW',sec:'I',label:'Dimension check 尺寸检查 — W2440 mm',spec:'2440 mm, dung sai theo PO / PPS',kind:'num'},
  {id:'dimD',sec:'I',label:'Dimension check 尺寸检查 — W1220 mm',spec:'1220 mm, dung sai theo PO / PPS',kind:'num'},
  {id:'square',sec:'I',label:'Squareness check 垂直度检查',spec:'Độ vuông góc theo bản vẽ / PPS',kind:'num'},
  {id:'thick',sec:'I',label:'Thickness check 厚度检查',spec:'Theo PO (mẫu báo cáo: size 12.15 – 12.24 mm)',kind:'num'},
  {id:'moist',sec:'I',label:'Moisture check 湿度检查 — Check MC% for plywood',spec:'8% – 10%',kind:'num'},
  {id:'gloss',sec:'I',label:'Gloss check 光泽检查',spec:'35 ± 5%',kind:'num'},
  {id:'density',sec:'I',label:'Density check 密度检查',spec:'Ghi số đo thực tế kg/m³',kind:'num'},
  {id:'adh',sec:'I',label:'Adhesion test 附着力测试',spec:'Đạt 4B theo ASTM D3359',kind:'sel',vals:ADH},
  {id:'front',sec:'II',label:'Front 正面',spec:'Ảnh mặt trước — đúng cấp mặt theo PO',kind:'photo',face:'faceA'},
  {id:'back',sec:'II',label:'Back 背面',spec:'Ảnh mặt sau — đúng cấp mặt theo PO',kind:'photo',face:'faceB'},
  {id:'plies',sec:'II',label:'7 plies 7层',spec:'Ảnh mặt cắt — kết cấu lõi 7 lớp',kind:'photo'},
  {id:'pps',sec:'III',label:'Verify against the approved PPS sample',spec:'Observe from a distance of 800–1000 mm 观察距离为 800 – 1000 毫米',kind:'photo'}
];
const TC_DEFECTS=[['Cong xoắn (twist warp)','critical'],['Độ cong vênh vượt tiêu chuẩn cho phép','critical'],['Ván nền bị thiếu liệu nằm ngoài tiêu chuẩn cho phép','critical'],['Lộ cốt (nền) ván','critical'],['Độ ẩm ngoài phạm vi cho phép','critical'],['Bề mặt UV chưa khô, bị dính tay','critical'],['Độ bám dính lớp phủ UV không đạt','critical'],['Tách lớp, bong lớp ván/ veneer','critical'],['Lệch màu, loang màu rõ','major'],['Veneer bị phồng giộp, bong tróc, thiếu','major'],['Vết keo','major'],['Vết bột bả trám trét bị lem','major'],['Trầy, cấn móp, xước, sọc nhám vượt tiêu chuẩn cho phép','major'],['Lớp UV trên bề mặt không đều','major'],['Bụi nổi nhìn thấy bằng mắt thường','major'],['Lỗ kim hoặc bọt khí trên bề mặt UV','major'],['Sần sùi, gợn sóng nhìn thấy ở khoảng cách thông thường','major']];

const WW_CRIT=['Quy cách sản phẩm','Hình dáng sản phẩm','Quy cách lỗ khoan','Quy cách ngàm rãnh','Vị trí lỗ khoan, ngàm-rãnh-mộng','Kết cấu (chắc chắn)','Trầy xước','Bo cạnh (lẹm cạnh, không đều)','Vị trí giáp mí (hở - cao thấp)','Vết dao - vết nhám','Sứt mẻ','Lồi lõm','Khác'];
const WW_SHOTS={'Cánh':['Tổng quan mặt trước','Tổng quan mặt sau','Chiều dài','Chiều rộng','Độ dày','Chiều rộng đố','Đường kính lỗ bản lề','Độ sâu lỗ bản lề','Vị trí lỗ bản lề','Bo cạnh R3'],'Mặt hộc':['Tổng quan mặt trước','Tổng quan mặt sau','Chiều dài','Chiều rộng','Độ dày','Chiều rộng đố','Bo cạnh R3','Độ cao panel - đố (bản vẽ 5.9mm)'],'Cabinet set':['Tổng quan bộ đã ráp','Mặt sau / hậu','Chiều cao','Chiều rộng','Chiều sâu','Đường chéo (vuông góc)','Khe hở cánh','Hardware']};
const WW_LOAD=['Pallet cần có tấm lót MDF','Trải màng foam lên bề mặt MDF','Chất xếp từng lớp','Các chồng ngăn nhau bằng foam — chồng cao 10 tấm','Chất xếp cao max 1.8 m','Quấn PE bao quanh kiện hàng','Bọc foam, nẹp góc cạnh, quấn PE, đai 2 dây/chiều','Các pallet tập trung chuẩn bị giao','Hàng đưa lên xe','Giao hàng'];

const DIR_CP=[
  {st:'Rough Mill (Cutting, sawing, planning, glueing, Distressing…)',pts:'Material used · Quality of material · Select color · MC% · Laminate · Glue',crit:'Verify material with master sample. Reject non-conforming materials (dead knots, blue stain, water mark, sap gum…). MC% ≤ 10%.',smp:'5% pcs for each key components'},
  {st:'Machining (drilling, shaping, routering…) stage · Assembly',pts:'Measure dimensions · Tenon / Mortise · Squareness for the key components · Scan 4 sides · Grooves',crit:'MC% must be ≤ 10%. Prefer within 6–9%.',smp:'5% pcs for each key components'},
  {st:'Sanding',pts:'Sanding A, B surfaces · Check joints · Check grooves…',crit:'Must be smooth. No sanding marks, glue marks. All edges should be sanded radius as master sample.',smp:'5% pcs for each key components'},
  {st:'Finishing stage',pts:'Matching color with MCP · Sheen / Gloss · X-rite values',crit:'Approved color panel. All components in the product should match color and gloss.',smp:'Random check for each key components'},
  {st:'Preparation before packing',pts:'Carton layout · PO sticker · Hardware bag / blister · Desiccant bag · Law label · Packing material',crit:'Approved carton layout; standard for hardware bag, desiccant, law label; MTL packing test or in-house test report.',smp:'Random check for each key components'}
];
const DIR_SECTIONS=[['moist','Moisture content inspection'],['dim','Glue application and dimension inspection'],['finish','Finish inspection'],['primer','AC primer application on the production line'],['topcoat','AC topcoat application on the production line'],['color','Color comparison with the master sample'],['sheen','Sheen inspection']];

const PIG_STEPS=[['White wood','Hàng trắng','Check 100%'],['Submit the painting process','NCC Sơn cung cấp quy trình sơn','Quy trình được ký và đóng mộc bởi cty Sơn'],['UV Center Panel and Rails','UV Panel và đố','*Ngoại quan: 100% *Bám dính, Độ dày, X-rite: 10–20%'],['Primer','Sơn lót','*Ngoại quan: 100% *Bám dính, Độ dày, X-rite: 1pc'],['Finish one sample first','Sơn bóng thử trước 1 mẫu','Theo dõi thông số màu – bóng, nếu đạt sẽ sơn hết các mẫu còn lại'],['Top Coat','Sơn bóng','*Ngoại quan: 100% *Độ bóng, độ dày *Bám dính: 1pc *X-Rite *Xem màu phòng đèn'],['Daily Color and Gloss Monitoring','Theo dõi màu – độ bóng mỗi ngày','7–10 mẫu, so với mẫu ở bước 5 · After 7 days'],['Check finish good','Đánh giá sản phẩm hoàn thiện','Check 100% · thông tin QC Fabuwood trước khi gửi test KCMA'],['Test KCMA','Test KCMA (nếu KH yêu cầu)','4 pcs · sau 200h'],['Sample approval','Ký mẫu','7 pcs']];
const PIG_SECS=[
  ['ww','I. WHITE WOOD (HÀNG TRẮNG)','QC Staff',[['Moisture / Độ ẩm','7-10%','num'],['Dimensions (As per drawing) / Quy cách (Theo bản vẽ)','Theo bản vẽ'],['Profile (As per drawing) / Hình dạng theo bản vẽ','Theo bản vẽ'],['Sturdy Construction / Kết cấu chắc chắn','Chắc chắn'],['Appearance: As per Quality Standards / Ngoại quan: Theo TCCL','Theo TCCL']]],
  ['uv','II. UV COATING (LÓT UV)','Cuối chuyền UV',[['1. Adhesion test / Độ bám dính — Center Panel / Tấm trung tâm','4B-5B','sel'],['1. Adhesion test / Độ bám dính — Rail / Thanh đố','4B-5B','sel'],['2. Measure dry coating thickness / Độ dày sơn','2.2-3 mils','num'],['3. X-Rite color values (D65/10) / Giá trị X-Rite đèn D65/10','Compare: L*= a*= b*=','lab']]],
  ['primer','III. PRIMER / BASE COAT APPLICATION (SƠN LÓT AC)','Sau 1.5h / 24h',[['1. Adhesion test / Độ bám dính (sau 24h)','4B-5B','sel'],['2. Dry coating thickness / Độ dày sơn (sau 1.5h)','3.5-4.5 mil','num'],['2. Dry coating thickness / Độ dày sơn (sau 24h)','3.5-4.5 mil','num'],['3. X-Rite color values (D65/10) (sau sấy 1.5h)','Compare: L*= a*= b*=','lab']]],
  ['top','IV. TOPCOAT (HOÀN THIỆN BÓNG AC)','Sau 1.5h / 24h',[['1. Adhesion test / Độ bám dính (sau 24h)','4B-5B','sel'],['2. Dry coating thickness / Độ dày sơn (sau 1.5h)','4.5-7 mil','num'],['2. Dry coating thickness / Độ dày sơn (sau 24h)','4.5-7 mil','num']]],
  ['fg','V. FINISHED GOODS (SẢN PHẨM HOÀN THIỆN)','QA-QC · Customer',[['Moisture / Độ ẩm','7-10%','num'],['Dimensions (As per drawing) / Quy cách (Theo bản vẽ)','Theo bản vẽ'],['Profile (As per drawing) / Hình dạng theo bản vẽ','Theo bản vẽ'],['Sturdy Construction / Kết cấu chắc chắn','Chắc chắn'],['Sheen / Độ bóng','Theo master','num'],['Adhesion / Bám dính','4B-5B','sel'],['Coating thickness / Độ dày sơn','4.5-7 mils','num'],['Color Shift: As per Master / Độ trượt màu: Theo master','Theo master'],['Appearance: As per Quality Standards / Ngoại quan: Theo TCCL','Theo TCCL']]]
];
const PIG_TIMES=['After 15 min','After 12h','After 1 day','After 2 day','After 3 day','After 4 day','After 5 day','After 6 day','After 7 day'];
const ILLUM=['D65/10','F02/10','A10'];
const KCMA=[['Adhesion / Bám dính','ASTM D3359-17 / EN ISO 2409:2020','4B-5B'],['Dry film thickness / Độ dày màng sơn','ASTM D6132-97 · PosiTector','4.5-7 mils'],['Gloss / Độ bóng','ASTM 523-14 · máy đo bóng','Theo yêu cầu từng màu'],['Yellowing / UV resistance','QUV UVA-351 · 200h','Màu và bóng trong dung sai sau test'],['Shrinkage & heat resistance — KCMA 9.2','120°F ±5 · 70% RH · 24h','No discoloration, blistering, checking'],['Hot & cold check resistance — KCMA 9.3','Hotbox 120°F ↔ cold box −5°F · 5 cycles','No discoloration, blistering, checking'],['Chemical resistance — KCMA 9.4','3cc mỗi hóa chất · 24h (mù tạt 1h)','No discoloration, stain or whitening'],['Detergent & water resistance — KCMA 9.5','#8 cellulose sponge · 24h','No discoloration, blistering, checking'],['MEK resistance','Rag MEK · 100 double rubs','No burnish of film, no paint on rag']];
const FIN_PACK=['Carton layout đúng bản duyệt','PO sticker / shipping mark đúng PO, SKU','Hardware bag / blister đủ, dán kín','Desiccant bag (gói hút ẩm)','Law label','Vật liệu đóng gói: foam, nẹp góc, PE','Số kiện khớp packing list','Drop test / MTL packing test'];
const CONCL={pass:'Đạt / PASS',cond:'Đạt có điều kiện / CONDITIONAL',fail:'Không đạt / FAIL'};

TEMPLATES.PLY=PLY_ITEMS.map(i=>[i.id,i.label,i.spec,i.kind]);
TEMPLATES.WW=WW_CRIT.map((c,k)=>['c'+k,c,'✔ / x','visual']);
TEMPLATES.DIR=DIR_CP.map((c,k)=>['cp'+k,c.st,c.crit,'visual']);
TEMPLATES.PIG=PIG_SECS.flatMap(s=>s[3].map((r,k)=>[s[0]+k,r[0],r[1],r[2]||'visual']));
TEMPLATES.FIN=FIN_PACK.map((c,k)=>['pk'+k,c,'','visual']);

// ── helpers ──
const RES={PLY:['pass','pending','fail'],DIR:['pass','fail'],PIG:['pass','fail'],FIN:['pass','fail','na'],WW:['pass','fail','na']};
const RES_L={PLY:{pass:'Pass',pending:'Pending',fail:'Fail'},DIR:{pass:'OK',fail:'NG'},PIG:{pass:'P · Đạt',fail:'F · Không đạt'},FIN:{pass:'Pass',fail:'Fail',na:'N/A'}};
function dget(o,p){return p.split('.').reduce((a,k)=>a==null?a:a[k],o);}
function dset(o,p,v){const ks=p.split('.'),last=ks.pop();const t=ks.reduce((a,k)=>(a[k]==null?(a[k]={}):a[k]),o);t[last]=v;}
let _dfT=null;const dfSave=()=>{clearTimeout(_dfT);_dfT=setTimeout(()=>saveDB(),500);};
window.dfSet=(id,p,v,re)=>{const ins=gi(id);dset(ins,p,v);docSync(ins);dfSave();if(re)rerenderDoc(id);};
window.dfPhoto=(id,p)=>pickPhotos(urls=>{const ins=gi(id);let a=dget(ins,p);if(!Array.isArray(a)){a=[];dset(ins,p,a);}pushPhotos(a,urls);photoAdded(ins,urls.length);rerenderDoc(id);});
window.dfDelPhoto=(id,p,j)=>{const ins=gi(id);dget(ins,p).splice(j,1);saveDB();rerenderDoc(id);};
window.dfAdd=(id,p,obj)=>{const ins=gi(id);let a=dget(ins,p);if(!Array.isArray(a)){a=[];dset(ins,p,a);}a.push(JSON.parse(obj));docSync(ins);saveDB();rerenderDoc(id);};
window.dfDel=(id,p,j)=>{const ins=gi(id);dget(ins,p).splice(j,1);docSync(ins);saveDB();rerenderDoc(id);};
function rerenderDoc(id){
  if(!document.getElementById('df-root')) return;
  const sc=[document.scrollingElement,document.querySelector('.main'),document.getElementById('page-content')].filter(Boolean).map(e=>[e,e.scrollTop]);
  renderDocForm(id); sc.forEach(([e,t])=>e.scrollTop=t);
}
const V=(v)=>v==null||v===''?'—':esc(v);
function dfIsDate(p){const k=p.split('.').pop();return /^(date|.*Date)$/.test(k)||(/\.header\./.test(p)&&/^(start|completion|created)$/.test(k));}
function dfToISO(v){v=String(v??'').trim();if(!v)return '';let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;m=v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);if(m){const y=m[3].length===2?'20'+m[3]:m[3];return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;}return null;}
function inp(id,p,v,ro,o={}){
  if(!o.type&&dfIsDate(p)){const iso=dfToISO(v);if(iso!==null){
    if(ro) return `<span class="df-val">${iso?iso.split('-').reverse().join('/'):V(v)}</span>`;
    return `<input class="form-input df-in df-date" style="${o.w?'min-width:'+o.w+';':''}" type="date" value="${iso}" onchange="dfSet('${id}','${p}',this.value${o.re?',1':''})">`;}}
  if(ro) return `<span class="df-val">${V(v)}</span>`;
  return `<input class="form-input df-in" style="${o.w?'width:'+o.w+';':''}" type="${o.type||'text'}" value="${esc(v??'')}" placeholder="${esc(o.ph||'')}" onchange="dfSet('${id}','${p}',this.value${o.re?',1':''})">`;
}
function sel(id,p,v,opts,ro,re=1){
  if(ro) return `<span class="df-val">${V((opts.find(o=>Array.isArray(o)&&o[0]===v)||[])[1]||v)}</span>`;
  return `<select class="form-select df-in" onchange="dfSet('${id}','${p}',this.value,${re})"><option value="">—</option>${opts.map(o=>{const [val,lab]=Array.isArray(o)?o:[o,o];return `<option value="${esc(val)}" ${val===v?'selected':''}>${esc(lab)}</option>`;}).join('')}</select>`;
}
function etxt(id,p,v,ro,cls=''){
  if(ro) return `<div class="df-pre ${cls}">${esc(v||'')}</div>`;
  const rows=Math.max(1,String(v||'').split('\n').reduce((a,l)=>a+Math.ceil((l.length||1)/110),0));
  return `<textarea class="form-textarea df-in df-etxt ${cls}" rows="${rows}" oninput="autoGrow(this)" onchange="dfSet('${id}','${p}',this.value)">${esc(v||'')}</textarea>`;
}
function txt(id,p,v,ro,ph=''){
  if(ro) return `<div class="df-val df-pre">${V(v)}</div>`;
  return `<textarea class="form-textarea df-in" placeholder="${esc(ph)}" onchange="dfSet('${id}','${p}',this.value)">${esc(v||'')}</textarea>`;
}
function ppf(id,p,v,ro,type){
  const L=RES_L[type]||RES_L.PLY;
  if(ro) return `<span class="df-res ${resCls(v)||'none'}">${esc(resCls(v)&&L[v]||'—')}</span>`;
  return `<div class="ppf">${(RES[type]||RES.PLY).map(o=>`<button type="button" class="ppf-b ${o} ${v===o?'on':''}" onclick="dfSet('${id}','${p}','${v===o?'':o}',1)">${L[o]}</button>`).join('')}</div>`;
}
function phBlock(id,p,arr,ro,label='📷 Ảnh'){
  arr=arr||[];
  if(ro) return arr.length?thumbsHtml(arr,null):'';
  return `<div class="df-ph"><button type="button" class="btn btn-outline btn-sm" onclick="dfPhoto('${id}','${p}')">${label}${arr.length?` (${esc(arr.length)})`:''}</button>${thumbsHtml(arr,j=>`dfDelPhoto('${id}','${p}',${j})`)}</div>`;
}
function sevSel(id,p,v){return `<div class="sev-btns">${['critical','major','minor'].map(s=>`<button type="button" class="sev-btn ${v===s?'active '+s:''}" onclick="dfSet('${id}','${p}.severity','${s}',1)">${{critical:'Critical · Nghiêm trọng',major:'Major · Lỗi nặng',minor:'Minor · Lỗi nhẹ'}[s]}</button>`).join('')}</div>`;}
const tbl=(head,rows,cls='')=>`<div class="df-scroll"><table class="df-tbl ${cls}"><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
const secH=t=>`<div class="df-sec">${t}</div>`;
const sevName={critical:'Critical',major:'Major',minor:'Minor'};

function itemCard(ins,k,ro,o={}){
  const it=ins.checklistItems[k],id=ins.id,p='checklistItems.'+k;
  let val='';
  if(it.kind==='num'||it.kind==='text') val=inp(id,p+'.value',it.value,ro,{w:'170px',ph:'Kết quả đo'});
  else if(it.kind==='sel') val=sel(id,p+'.value',it.value,it.vals||ADH,ro,0);
  else if(it.kind==='lab') val=['L','a','b'].map(c=>`<span class="df-lab">${c}* ${inp(id,p+'.lab.'+c,(it.lab||{})[c],ro,{w:'64px'})}</span>`).join('');
  return `<div class="df-item ${resCls(it.result)?'st-'+resCls(it.result):''}">
    <div class="df-item-h"><div class="df-item-t"><b>${o.no||k+1}. ${esc(o.label||it.label)}</b>${ro?(it.spec?`<div class="df-spec">${esc(it.spec)}</div>`:''):(it.spec!=null&&it.spec!==''||it.kind?etxt(id,p+'.spec',it.spec,false,'df-spec'):'')}</div>
      <div class="df-item-r">${val}${ppf(id,p+'.result',it.result,ro,ins.type)}</div></div>
    ${it.result==='fail'?(ro?(it.failDesc||it.severity?`<div class="df-fail ro"><b>${sevName[it.severity]||''}</b> ${esc(it.failDesc||'')}</div>`:''):`<div class="df-fail">${sevSel(id,p,it.severity)}${inp(id,p+'.failDesc',it.failDesc,false,{ph:'Mô tả lỗi'})}<button type="button" class="btn btn-warn btn-sm" onclick="createNCRFromItem('${id}',${k})">+ Tạo NCR</button></div>`):''}
    <div class="df-item-f">${phBlock(id,p+'.photos',it.photos,ro)}${ro?(it.note?`<span class="df-note">💬 ${esc(it.note)}</span>`:''):inp(id,p+'.note',it.note,false,{ph:'Ghi chú / Note'})}</div>
  </div>`;
}
const mkItem=(o)=>Object.assign({result:null,value:'',note:'',failDesc:'',severity:null,photos:[]},o);
function linesOf(ins){
  const ids=ins.pos&&ins.pos.length?ins.pos:[ins.poId];
  return ids.flatMap(pid=>(getPO(pid).lines||[]).map(l=>({...l,po:pid})));
}
const partOf=l=>/^Mặt hộc/i.test(l.name)?'Mặt hộc':/cabinet/i.test(l.name)?'Cabinet set':/^Frame/i.test(l.name)?'Frame':/^Door/i.test(l.name)?'Door':'Cánh';
const today=()=>localISODate();

function initDoc(ins){
  const po=getPO(ins.poId),u=getUser(ins.assignedTo),L=linesOf(ins);
  if(ins.type==='PLY'){
    ins.checklistItems=PLY_ITEMS.map(i=>mkItem({...i,label:i.label}));
    ins.doc={header:{reportNo:'VHGLF '+today().split('-').reverse().join(''),factoryFull:FACTORY_FULL[po.factory]||po.factory,product:(L[0]||{}).name||po.product,itemNo:L.map(l=>l.code).join(', '),poNumber:po.id.replace(/^PO-/,''),dimension:'W2440 x D1220 x H12 mm',pkg:'Pallet height 栈板高度 ≤ 915mm',weight:'',qty:po.qty,sampling:aqlN(po.qty),inspectors:u.name,size:PLY_SIZES[0],faceA:'D+',faceB:'D',uv:''},
      reqNote:{},ppsPhotos:[],defects:[],rej:0,deviations:'',requirement:'',conclusion:''};
  }else if(ins.type==='WW'){
    const codes=ins.codes;
    ins.doc={header:{date:today(),factory:po.factory,po:(ins.pos||[ins.poId]).map(x=>x.replace(/^PO-/,'')).join(' '),},
      items:L.filter(l=>!codes||codes.includes(l.code)).map(l=>({po:l.po,code:l.code,part:partOf(l),slsx:l.qty,slkiem:aqlN(l.qty),crit:WW_CRIT.map(()=>''),kl:'',dg:'',ph:{}})),
      load:{},improve:[],note:'* Đánh dấu ✔ nếu ĐẠT và x nếu KHÔNG ĐẠT',conclusion:''};
    docSync(ins);
  }else if(ins.type==='DIR'){
    ins.checklistItems=DIR_CP.map((c,k)=>mkItem({id:'cp'+k,label:c.st,spec:c.crit,kind:'visual'}));
    ins.doc={header:{mode:'Inline',factory:po.factory,date:today(),customer:po.buyer,color:'',supplier:'',collection:'',reportedBy:u.name,approvedBy:'Mr. Tín'},
      rows:L.map(l=>({po:l.po.replace(/^PO-/,'PO '),desc:partOf(l),code:l.code,qo:l.qty,qi:'',cr:0,ma:0,mi:0,rj:0,rm:'Inline'})),material:'',sec:{},defects:[],conclusion:'',note:''};
  }else if(ins.type==='PIG'){
    ins.checklistItems=PIG_SECS.flatMap(s=>s[3].map((r,k)=>mkItem({id:s[0]+k,sec:s[0],label:r[0],spec:r[1],kind:r[2]||'text',vals:r[2]==='sel'?ADH:undefined,when:s[2],date:'',by:''})));
    ins.doc={header:{start:today(),completion:'',doorStyle:'',customer:po.buyer,color:'',preparedBy:u.name,vendor:po.factory,code:(L[0]||{}).code||'',standard:'',masterNo:'01',processSheet:'',substrate:'',created:''},
      steps:PIG_STEPS.map(()=>({ok:false,date:''})),ref:{},xr:{},kcma:KCMA.map(()=>({r:'',note:''})),approval:{qty:7,signed:false},conclusion:'',note:''};
  }else if(ins.type==='FIN'){
    ins.checklistItems=FIN_PACK.map((c,k)=>mkItem({id:'pk'+k,label:c,spec:'',kind:'visual'}));
    ins.doc={header:{date:today(),factory:po.factory,customer:po.buyer,level:'G-II',aqlMa:'2.5',aqlMi:'4.0',inspector:u.name},
      rows:L.map(l=>({po:l.po.replace(/^PO-/,'PO '),desc:partOf(l),code:l.code,qo:l.qty,qi:aqlN(l.qty),cr:0,ma:0,mi:0,rj:0,rm:'Final'})),defects:[],conclusion:'',note:''};
  }
}
function wwKL(r){ if(r.kl==='N/A') return 'N/A'; if(r.crit.some(c=>c==='F')) return 'Failed'; if(r.crit.slice(0,12).every(c=>c==='P')) return 'Passed'; return ''; }
function docSync(ins){
  if(!ins||!ins.doc) return;
  if(ins.type==='WW'){
    const old=ins.checklistItems||[];
    ins.checklistItems=ins.doc.items.map((r,k)=>{const kl=r.kl==='N/A'?'N/A':(r.kl||wwKL(r));const o=old[k]||{};
      return {id:'row'+k,label:`${r.code} · ${r.part}`,spec:`SL SX ${r.slsx} · SL kiểm ${r.slkiem||'N/A'}`,kind:'visual',result:kl==='Passed'?'pass':kl==='Failed'?'fail':kl==='N/A'?'na':null,note:r.dg||'',failDesc:o.failDesc||r.crit.map((c,j)=>c==='F'?WW_CRIT[j]:'').filter(Boolean).join(', '),severity:o.severity||'major',photos:[]};});
  }
}
window.wwCrit=(id,k,j)=>{const ins=gi(id),r=ins.doc.items[k];const c=r.crit[j];r.crit[j]=c===''?'P':c==='P'?'F':'';if(r.kl!=='N/A')r.kl=wwKL(r);docSync(ins);dfSave();rerenderDoc(id);};
window.wwAllPass=(id,k)=>{const ins=gi(id),r=ins.doc.items[k];r.crit=WW_CRIT.map((_,j)=>j<12?'P':'');r.kl='Passed';docSync(ins);dfSave();rerenderDoc(id);};
const dE=(a,b)=>{if(!a||!b)return NaN;const d=['L','a','b'].map(c=>(+a[c])-(+b[c]));if(d.some(isNaN)||['L','a','b'].some(c=>a[c]===''||a[c]==null||b[c]===''||b[c]==null))return NaN;return Math.sqrt(d.reduce((s,x)=>s+x*x,0));};

// ── per-type HTML ──
function kv(rows){return `<div class="df-scroll"><table class="df-tbl df-kv"><tbody>${rows.map(r=>`<tr>${r.map(([l,h],i)=>`<th>${l}</th><td>${h}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
function conclHtml(ins,ro){
  const id=ins.id,D=ins.doc;
  return `<div class="df-concl">${secH('KẾT LUẬN / CONCLUSION')}${ro?`<span class="df-res ${D.conclusion==='pass'?'pass':D.conclusion==='fail'?'fail':D.conclusion?'pending':'none'}" style="font-size:14px">${CONCL[D.conclusion]||'Chưa kết luận'}</span>`:`<div class="ppf">${Object.entries(CONCL).map(([k,l])=>`<button type="button" class="ppf-b ${k==='pass'?'pass':k==='fail'?'fail':'pending'} ${D.conclusion===k?'on':''}" onclick="dfSet('${id}','doc.conclusion','${k}',1)">${l}</button>`).join('')}</div>`}</div>`;
}
function plyHtml(ins,ro){
  const id=ins.id,D=ins.doc,H=D.header,P='doc.header.',I=ins.checklistItems;
  const f=(k,o)=>inp(id,P+k,H[k],ro,o);
  let h=kv([
    [['Report number',f('reportNo')],['PO Number 订单号',f('poNumber')]],
    [['Factory 工厂',f('factoryFull')],['Item Number 项目编号',f('itemNo')]],
    [['Product Description 产品描述',f('product')],['Product Dimension 产品尺寸',f('dimension')]],
    [['Package height 包装高度',f('pkg')],['Net Weight (Kg/ Lbs) 净重',f('weight')]],
    [['Number of orders 总订单数量',f('qty',{re:1})+' pcs'],['Sampling rate 抽检数量',f('sampling')+`<span class="df-hint">AQL G-II gợi ý: ${aqlN(H.qty)}</span>`]],
    [['QC Inspector',f('inspectors')],['Size tấm',sel(id,P+'size',H.size,PLY_SIZES,ro)]],
    [['Mặt A / Mặt B',sel(id,P+'faceA',H.faceA,PLY_FACES,ro)+' / '+sel(id,P+'faceB',H.faceB,PLY_FACES,ro)],['Lăn UV',sel(id,P+'uv',H.uv,PLY_UV,ro)]]
  ]);
  h+=`<div class="df-box"><b>APPROVED PPS SAMPLE 已批准的 PPS 样品</b> ${phBlock(id,'doc.ppsPhotos',D.ppsPhotos,ro,'📷 Ảnh mẫu PPS')}</div>`;
  const RT=D.reqTitle||{},RD=D.reqDesc||{};
  h+=tbl(['Stt','Item','Description 描述','Note 备注'],PLY_REQ.map(([t,d],k)=>`<tr class="rq-row"><td class="rq-n"><span class="ps-n">${k+1}</span></td><td class="rq-t" style="min-width:110px">${ro?`<b>${esc(RT[k]??t)}</b>`:etxt(id,'doc.reqTitle.'+k,RT[k]??t,ro,'df-b')}</td><td class="rq-d">${etxt(id,'doc.reqDesc.'+k,RD[k]??d,ro)}</td><td class="rq-note">${etxt(id,'doc.reqNote.'+k,(D.reqNote||{})[k],ro).replace('<textarea','<textarea placeholder="Ghi chú 备注…"')}</td></tr>`).join(''),'rq-tbl');
  PLY_SECS.forEach(([s,t])=>{h+=secH(t);I.forEach((it,k)=>{if(it.sec!==s)return;const face=it.face?` ${H[it.face]||''}`:'';h+=itemCard(ins,k,ro,{label:it.face?it.label.replace(/ (正面|背面)/,face+' $1'):it.label,no:k+1});});});
  h+=secH('IV. DEFECTS 缺陷');
  const dl=`<datalist id="tc-def">${TC_DEFECTS.map(d=>`<option value="${esc(d[0])}">`).join('')}</datalist>`;
  h+=tbl(['#','Defect / Lỗi (TC-VHGLF)','Severity','Q.ty (pcs)','Ảnh',ro?'':''],(D.defects||[]).map((d,k)=>`<tr><td>${k+1}</td><td>${ro?esc(d.d):`<input class="form-input df-in" list="tc-def" value="${esc(d.d||'')}" onchange="dfSetDefect('${id}','${k}',this.value)">`}</td><td>${sel(id,`doc.defects.${k}.sev`,d.sev,[['critical','Critical'],['major','Major'],['minor','Minor']],ro)}</td><td>${inp(id,`doc.defects.${k}.qty`,d.qty,ro,{w:'70px',re:1})}</td><td>${phBlock(id,`doc.defects.${k}.photos`,d.photos,ro)}</td><td>${ro?'':`<button type="button" class="btn btn-outline btn-sm" onclick="dfDel('${id}','doc.defects',${k})">✕</button>`}</td></tr>`).join('')||`<tr><td colspan="6" class="df-empty">Không có lỗi ghi nhận</td></tr>`)+(ro?'':dl+`<button type="button" class="btn btn-outline btn-sm" onclick="dfAdd('${id}','doc.defects','{&quot;d&quot;:&quot;&quot;,&quot;sev&quot;:&quot;major&quot;,&quot;qty&quot;:1,&quot;photos&quot;:[]}')">+ Thêm lỗi</button> <span class="df-hint">Phân loại lỗi theo TC-VHGLF: Cr (1–8) / S (9–17). AQL G-II · S 2.5 / M 4.0</span>`);
  const s=sev=>(D.defects||[]).filter(x=>x.sev===sev).reduce((a,x)=>a+(+x.qty||0),0);
  h+=tbl(['No.#','Item#','Description','Item# Code','Q.ty Order','Q.ty Inspection','Critical 严重','Major','Minor','Q.ty Reject'],`<tr><td>PO ${esc(H.poNumber)}</td><td>PLYWOOD</td><td>${esc(H.product)}</td><td>${esc(H.itemNo)}</td><td>${V(H.qty)}</td><td>${V(H.sampling)}</td><td>${s('critical')}</td><td>${s('major')}</td><td>${s('minor')}</td><td>${inp(id,'doc.rej',D.rej,ro,{w:'60px'})}</td></tr>`);
  const st=k=>{const it=I.find(x=>x.id===k)||{};return ({pass:'PASS',fail:'FAIL',pending:'PENDING'})[it.result]||'—';};
  h+=secH('OVERALL ASSESSMENT 总体评估');
  const autoAss=`1. Dimensions 尺寸: ${st('dimW')} / ${st('dimD')} · Squareness: ${st('square')} · Thickness: ${st('thick')}\n2. Veneer 饰面: Front ${st('front')} / Back ${st('back')} · Construction 7 plies: ${st('plies')}\n3. Moisture 水分: ${st('moist')}\n4. Gloss 光泽: ${st('gloss')} (35 ± 5%)\n5. UV coating adhesion test 涂层附着力测试: ${st('adh')} · Density: ${st('density')}\n6. Verify PPS: ${st('pps')}`;
  h+=etxt(id,'doc.assessment',D.assessment??autoAss,ro);
  if(!ro) h+=`<div class="df-hint" style="margin-top:4px">Tự điền theo kết quả kiểm, có thể sửa tự do. <button type="button" class="df-mini" onclick="dfSet('${id}','doc.assessment',undefined,1)">↻ Tạo lại từ kết quả</button></div>`;
  h+=`<div class="df-lbl">Recorded Defects / Deviations 记录的缺陷 (mỗi dòng một mục)</div>${txt(id,'doc.deviations',D.deviations,ro,'VD: Dead knots exceeding the standard – surface B …')}`;
  h+=`<div class="df-lbl">REQUIREMENT 要求</div>${txt(id,'doc.requirement',D.requirement,ro,'VD: Discuss the actual status of the order with the customer.')}`;
  return h+conclHtml(ins,ro);
}
function wwDef(r){return (+r.cr||0)+(+r.mj||0)+(+r.mn||0);}
function wwHtml(ins,ro){
  const id=ins.id,D=ins.doc,H=D.header,P='doc.header.';
  const N=D.items.reduce((a,r)=>a+(+r.slsx||0),0),K=D.items.reduce((a,r)=>a+(r.kl==='N/A'?0:+r.slkiem||0),0);
  let h=kv([[['Ngày',inp(id,P+'date',H.date,ro)],['Nhà máy',inp(id,P+'factory',H.factory,ro)]],[['PO',inp(id,P+'po',H.po,ro)],['Số lượng đơn hàng',N.toLocaleString('vi-VN')+' pcs']]]);
  h+=secH('I. DỮ LIỆU CHUNG');
  const head=['Stt','Chi tiết','Tên (mã) sản phẩm / chi tiết','SL Sản xuất','SL Kiểm tra (Level II)',...WW_CRIT.map(c=>`<span class="vt">${c}</span>`),'Nghiêm trọng','Lỗi nặng','Lỗi nhẹ','Tổng lỗi','Kết luận'];
  let prev='';
  const rows=D.items.map((r,k)=>{const same=r.code===prev;prev=r.code;const kl=r.kl==='N/A'?'N/A':(r.kl||wwKL(r));
    return `<tr class="${kl==='Failed'?'row-fail':kl==='N/A'?'row-na':''}"><td>${k+1}</td><td>${esc(r.part)}</td><td>${same?'':`<b class="ww-code" onclick="wwPhotos('${id}',${k},${ro?1:0})">${esc(r.code)}</b>`}${ro||kl==='N/A'?'':` <button type="button" class="df-mini" title="Đánh dấu đạt 12 tiêu chí" onclick="wwAllPass('${id}',${k})">✔ all</button>`}${kl==='N/A'?'':(()=>{const n=Object.values(r.ph||{}).reduce((a,x)=>a+x.length,0);return ro&&!n?'':` <button type="button" class="df-mini ww-phb ${n?'has':''}" title="Hình ảnh thực tế của dòng này" onclick="wwPhotos('${id}',${k},${ro?1:0})">📷 ${n}</button>`;})()}</td><td>${inp(id,`doc.items.${k}.slsx`,r.slsx,ro,{w:'64px',re:1})}</td><td>${kl==='N/A'?'N/A':inp(id,`doc.items.${k}.slkiem`,r.slkiem,ro,{w:'56px',re:1})}</td>
      ${r.crit.map((c,j)=>`<td class="cc">${kl==='N/A'?'':ro?`<span class="ww-c ${c}">${c==='P'?'✔':c==='F'?'x':''}</span>`:`<button type="button" class="ww-c ${c}" onclick="wwCrit('${id}',${k},${j})">${c==='P'?'✔':c==='F'?'x':''}</button>`}</td>`).join('')}
      ${['cr','mj','mn'].map(f=>`<td class="cc">${kl==='N/A'?'':inp(id,`doc.items.${k}.${f}`,r[f],ro,{w:'44px',re:1})}</td>`).join('')}
      <td class="cc ww-tot">${kl==='N/A'?`<span class="df-hint" title="${esc(r.dg||'')}">N/A</span>`:(()=>{const t=wwDef(r);return t?`<b style="color:var(--fail)">${t}</b>`:'<span style="color:var(--muted)">0</span>';})()}</td>
      <td>${ro?`<span class="df-res ${kl==='Passed'?'pass':kl==='Failed'?'fail':kl?'na':'none'}">${kl||'—'}</span>`:sel(id,`doc.items.${k}.kl`,r.kl==='N/A'?'N/A':kl,['Passed','Failed','N/A'])}</td></tr>`;}).join('');
  const sd=f=>D.items.reduce((a,r)=>a+(r.kl==='N/A'?0:+r[f]||0),0);
  h+=tbl(head,rows+`<tr class="row-sum"><td colspan="3"><b>Sum</b></td><td><b>${N}</b></td><td><b>${K}</b></td><td colspan="${esc(WW_CRIT.length)}"></td><td class="cc"><b>${sd('cr')}</b></td><td class="cc"><b>${sd('mj')}</b></td><td class="cc"><b>${sd('mn')}</b></td><td class="cc"><b>${sd('cr')+sd('mj')+sd('mn')}</b></td><td><b>${D.items.some(r=>(r.kl||wwKL(r))==='Failed')?'Failed':'Passed'}</b></td></tr>`,'df-ww');
  h+=`<div class="df-hint">* Đánh dấu ✔ nếu ĐẠT và x nếu KHÔNG ĐẠT — bấm ô để đổi ✔ → x → trống. SL kiểm tự gợi ý theo AQL Level II.</div>`;
  h+=secH('II. HÌNH ẢNH THỰC TẾ');
  D.items.forEach((r,k)=>{if(r.kl==='N/A')return;const shots=WW_SHOTS[r.part]||WW_SHOTS['Cánh'];const n=Object.values(r.ph||{}).reduce((a,x)=>a+x.length,0);if(ro&&!n)return;
    h+=`<details class="df-det" ${ro?'open':''}><summary><b>${k+1}. ${esc(r.code)} – ${r.part==='Mặt hộc'?'MK':r.part==='Cánh'?'DOOR':esc(r.part).toUpperCase()}</b> <span class="df-hint">${n} ảnh</span></summary><div class="df-shots">${shots.map((s,j)=>{const a=(r.ph||{})[j]||[];if(ro&&!a.length)return '';return `<div class="df-shot"><div class="df-shot-t">${s}</div>${phBlock(id,`doc.items.${k}.ph.${j}`,a,ro,'📷')}</div>`;}).join('')}</div></details>`;});
  h+=secH('III. CHẤT XẾP – VẬN CHUYỂN');
  h+=`<div class="df-shots">${WW_LOAD.map((s,j)=>{const a=(D.load||{})[j]||[];if(ro&&!a.length)return '';return `<div class="df-shot"><div class="df-shot-t">${j+1}. ${s}</div>${phBlock(id,'doc.load.'+j,a,ro,'📷')}</div>`;}).join('')}</div>`;
  h+=secH('IV. CÁC ĐIỂM CẦN CẢI TIẾN');
  h+=tbl(['#','Nội dung','Ảnh',''],(D.improve||[]).map((x,k)=>`<tr><td>${k+1}</td><td>${inp(id,`doc.improve.${k}.t`,x.t,ro)}</td><td>${phBlock(id,`doc.improve.${k}.photos`,x.photos,ro)}</td><td>${ro?'':`<button type="button" class="btn btn-outline btn-sm" onclick="dfDel('${id}','doc.improve',${k})">✕</button>`}</td></tr>`).join('')||`<tr><td colspan="4" class="df-empty">—</td></tr>`)+(ro?'':`<button type="button" class="btn btn-outline btn-sm" onclick="dfAdd('${id}','doc.improve','{&quot;t&quot;:&quot;&quot;,&quot;photos&quot;:[]}')">+ Thêm điểm cải tiến</button>`);
  h+=`<div class="df-lbl">Ghi chú</div>${txt(id,'doc.note',D.note,ro)}`;
  return h+conclHtml(ins,ro);
}
function dirRowsTbl(ins,ro,P,cols){
  const id=ins.id,R=dget(ins,P)||[];
  const sum=k=>R.reduce((a,r)=>a+(+r[k]||0),0);
  const rows=R.map((r,k)=>`<tr><td>${inp(id,`${P}.${k}.po`,r.po,ro,{w:'90px'})}</td><td>${inp(id,`${P}.${k}.desc`,r.desc,ro,{w:'80px'})}</td><td>${inp(id,`${P}.${k}.code`,r.code,ro,{w:'150px'})}</td>${['qo','qi','cr','ma','mi','rj'].map(c=>`<td>${inp(id,`${P}.${k}.${c}`,r[c],ro,{w:'58px',re:1})}</td>`).join('')}<td>${inp(id,`${P}.${k}.rm`,r.rm,ro,{w:'90px'})}</td><td>${ro?'':`<button type="button" class="btn btn-outline btn-sm" onclick="dfDel('${id}','${P}',${k})">✕</button>`}</td></tr>`).join('');
  return tbl(cols,rows+`<tr class="row-sum"><td colspan="3"><b>Total</b></td>${['qo','qi','cr','ma','mi','rj'].map(c=>`<td><b>${sum(c)}</b></td>`).join('')}<td colspan="2"></td></tr>`)+(ro?'':`<button type="button" class="btn btn-outline btn-sm" onclick="dfAdd('${id}','${P}','{&quot;po&quot;:&quot;&quot;,&quot;desc&quot;:&quot;&quot;,&quot;code&quot;:&quot;&quot;,&quot;qo&quot;:0,&quot;qi&quot;:0,&quot;cr&quot;:0,&quot;ma&quot;:0,&quot;mi&quot;:0,&quot;rj&quot;:0,&quot;rm&quot;:&quot;&quot;}')">+ Thêm dòng</button>`);
}
const DIR_COLS=['No.# Item#','Description / Mô tả','Item# Code','Q.ty Order / SL đơn hàng','Q.ty Inspection / SL kiểm','Critical / Nghiêm trọng','Major / Lỗi nặng','Minor / Lỗi nhẹ','Q.ty Rejected / SL từ chối','Remark / Ghi chú',''];
function dirHtml(ins,ro){
  const id=ins.id,D=ins.doc,H=D.header,P='doc.header.',f=(k)=>inp(id,P+k,H[k],ro);
  let h=`<div class="df-box df-mode"><b>Loại báo cáo:</b> ${ro?`<b>${esc(H.mode)}</b>`:`<div class="ppf" style="display:inline-flex">${['Inline','Final','Re-Final'].map(m=>`<button type="button" class="ppf-b pending ${H.mode===m?'on':''}" onclick="dfSet('${id}','doc.header.mode','${m}',1)">${m}</button>`).join('')}</div>`}</div>`;
  h+=kv([[['FACTORY (NHÀ MÁY)',f('factory')],['DATE (NGÀY)',f('date')]],[['CUSTOMER (KHÁCH HÀNG)',f('customer')],['COLOR CODE / Mã màu',f('color')]],[['FINISHING SUPPLIERS',f('supplier')],['Collection Range',f('collection')]],[['REPORTED BY',f('reportedBy')],['REVIEW / APPROVED BY',f('approvedBy')]]]);
  h+=dirRowsTbl(ins,ro,'doc.rows',DIR_COLS);
  h+=secH('CONTROL PLAN ON PROCESS');
  h+=tbl(['Stage – Công đoạn','Inspection Point – Mục cần kiểm','Criteria / Tiêu chuẩn','Sampling Plan / SL kiểm','Kết quả','Ghi chú / Ảnh'],DIR_CP.map((c,k)=>{const it=ins.checklistItems[k];return `<tr class="cp-row ${it.result==='fail'?'row-fail':''}" onclick="toggleRowOpen(event,this)"><td class="cp-st"><b>${esc(c.st)}</b><i class="cp-ex" aria-hidden="true"></i></td><td class="cp-d">${esc(c.pts)}</td><td class="cp-d">${esc(c.crit)}</td><td class="cp-d">${esc(c.smp)}</td><td class="cp-res">${ppf(id,`checklistItems.${k}.result`,it.result,ro,'DIR')}${it.result==='fail'&&!ro?`<div style="margin-top:6px">${sevSel(id,'checklistItems.'+k,it.severity)}<button type="button" class="btn btn-warn btn-sm" style="margin-top:4px" onclick="createNCRFromItem('${id}',${k})">+ Tạo NCR</button></div>`:''}</td><td>${inp(id,`checklistItems.${k}.note`,it.note,ro,{ph:'Ghi chú'})}${phBlock(id,`checklistItems.${k}.photos`,it.photos,ro,'📷')}</td></tr>`;}).join(''));
  h+=kv([[['Material used',inp(id,'doc.material',D.material,ro)]]]);
  {let g='';DIR_SECTIONS.forEach(([k,t])=>{const s=(D.sec||{})[k]||{};if(ro&&!(s.photos||[]).length&&!s.cap)return;const n=(s.photos||[]).length;g+=`<div class="dsl-i"><div class="dsl-t">${t}${n?`<span class="df-shot-n">${n} ảnh</span>`:''}</div><div class="df-shot-r">${inp(id,`doc.sec.${k}.cap`,s.cap,ro,{ph:'PO / mã hàng'})}${ro?'':`<button type="button" class="df-cam" aria-label="Thêm ảnh" onclick="dfPhoto('${id}','doc.sec.${k}.photos')"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button>`}</div>${n?thumbsHtml(s.photos,ro?null:j=>`dfDelPhoto('${id}','doc.sec.${k}.photos',${j})`):''}</div>`;});if(g)h+=`<div class="dsl">${g}</div>`;}
  h+=secH('PICTURES OF DEFECTS FOUND DURING THE INSPECTION');
  {const L=D.defects||[];const cam=`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>`;
   const g=L.map((d,k)=>{const n=(d.photos||[]).length;const P=`doc.defects.${k}`;return `<div class="dsl-i"><div class="dsl-t"><span class="dsl-no">${k+1}</span>Lỗi ${k+1}${n?`<span class="df-shot-n">${n} ảnh</span>`:''}${ro?'':`<button type="button" class="dsl-del" aria-label="Xoá lỗi ${k+1}" onclick="dfDel('${id}','doc.defects',${k})">✕</button>`}</div>${ro?`<div class="dsl-txt">${esc(d.t||'—')}</div>`:`<div class="df-shot-r"><textarea class="form-input df-in dsl-ta" rows="2" placeholder="PO · Item · Defect · Qty — VD: PO 48150 AF TIMBER DB24 Hairline 3/12 pcs" onchange="dfSet('${id}','${P}.t',this.value)">${esc(d.t||'')}</textarea><button type="button" class="df-cam" aria-label="Thêm ảnh lỗi ${k+1}" onclick="dfPhoto('${id}','${P}.photos')">${cam}</button></div>`}${n?thumbsHtml(d.photos,ro?null:j=>`dfDelPhoto('${id}','${P}.photos',${j})`):''}</div>`;}).join('');
   h+=g?`<div class="dsl">${g}</div>`:`<div class="df-empty" style="padding:10px 2px;color:var(--muted)">Không có lỗi</div>`;
   if(!ro)h+=`<button type="button" class="btn btn-outline btn-sm dsl-add" onclick="dfAdd('${id}','doc.defects','{&quot;t&quot;:&quot;&quot;,&quot;photos&quot;:[]}')">+ Thêm lỗi</button>`;}
  h+=`<div class="df-lbl">Ghi chú</div>${txt(id,'doc.note',D.note,ro)}`;
  return h+conclHtml(ins,ro);
}
function pigHtml(ins,ro){
  const id=ins.id,D=ins.doc,H=D.header,P='doc.header.',f=k=>inp(id,P+k,H[k],ro);
  let h=kv([[['Start Date / Ngày bắt đầu',f('start')],['Door style / Kiểu cửa',f('doorStyle')],['Customer / Khách hàng',f('customer')]],[['Completion Date / Ngày hoàn thiện',f('completion')],['Color / Màu',f('color')],['Prepared by / Lập bởi',f('preparedBy')]],[['Vendor name / Tên NCC',f('vendor')],['Code Product / Mã sản phẩm',f('code')],['','']]]);
  h+=secH('SAMPLE MAKING PROCESS CONTROL FLOW / LƯU TRÌNH KIỂM SOÁT QUÁ TRÌNH LÀM MẪU');
  h+=tbl(['Stt','Process / Bước','Remarks / Lưu ý','OK','Ngày'],PIG_STEPS.map((s,k)=>{const st=D.steps[k]||{};return `<tr class="pg-st ${st.ok?'row-ok':''}"><td class="ps-n">${k+1}</td><td class="ps-t"><b>${s[0]}</b><br><span>${s[1]}</span></td><td class="ps-r">${esc(s[2])}</td><td class="ps-ok">${ro?(st.ok?'✔ OK':''):`<label class="ps-chk"><input type="checkbox" ${st.ok?'checked':''} onchange="dfSet('${id}','doc.steps.${k}.ok',this.checked,1)"><span>OK</span></label>`}</td><td class="ps-d">${inp(id,`doc.steps.${k}.date`,st.date,ro,{w:'110px'})}</td></tr>`;}).join(''));
  PIG_SECS.forEach(([sk,t,when])=>{
    h+=secH(t);
    const idx=ins.checklistItems.map((it,k)=>[it,k]).filter(([it])=>it.sec===sk);
    h+=tbl(['Requirement / Yêu cầu','Date / Ngày','Check time','Check by','Result / Kết quả','Evaluation / Đánh giá','Actual Photos'],idx.map(([it,k])=>{const p='checklistItems.'+k;let val=it.kind==='sel'?sel(id,p+'.value',it.value,ADH,ro,0):it.kind==='lab'?['L','a','b'].map(c=>`<span class="df-lab">${c}*${inp(id,p+'.lab.'+c,(it.lab||{})[c],ro,{w:'58px'})}</span>`).join(''):inp(id,p+'.value',it.value,ro,{w:'100px'});
      return `<tr class="rq-row ${it.result==='fail'?'row-fail':''}"><td class="rq-t"><b>${esc(it.label)}</b><div class="df-spec">${esc(it.spec)}</div></td><td class="rq-d">${inp(id,p+'.date',it.date,ro,{w:'100px'})}</td><td class="rq-w">${esc(when)}</td><td class="rq-by">${(()=>{const dv=(ins.doc&&ins.doc.checkBy)||getUser(ins.assignedTo).name||'';if(!it.by&&dv)it.by=dv;return ro?`<span class="df-val">${esc(it.by||'')}</span>`:`<input class="form-input df-in df-by" style="width:90px" value="${esc(it.by||'')}" list="dl-qc" onchange="dfCheckBy('${id}',this.value)">`;})()}</td><td class="rq-v">${val}</td><td class="rq-e">${ppf(id,p+'.result',it.result,ro,'PIG')}${it.result==='fail'&&!ro?`<button type="button" class="btn btn-warn btn-sm" style="margin-top:4px" onclick="createNCRFromItem('${id}',${k})">+ NCR</button>`:''}</td><td class="rq-p">${phBlock(id,p+'.photos',it.photos,ro,'📷')}</td></tr>`;}).join(''));
    if(sk==='top'){
      h+=`<div class="df-lbl">3. X-RITE COLOR VALUES &amp; SHEEN / GIÁ TRỊ X-RITE VÀ ĐỘ BÓNG</div>`;
      h+=kv([[['Fabuwood Color Standard',f('standard')],['Master Color Standard # / Mẫu màu số',f('masterNo')]],[['Process Sheet # Used / Quy trình sơn số',f('processSheet')],['Substrate / Loại gỗ',f('substrate')]],[['Creation Date / Hoàn thành ngày',f('created')],['','']]]);
      const ref=D.ref||{};
      const head=['Waiting Time / Thời gian chờ','Date',...ILLUM.flatMap(il=>[`${il} L`,'a','b','ΔE']),'Sheen','X-Rite used'];
      const refRow=`<tr class="row-ref"><td><b>Master / Chuẩn</b></td><td></td>${ILLUM.map(il=>['L','a','b'].map(c=>`<td>${inp(id,`doc.ref.${il.replace('/','_')}.${c}`,(ref[il.replace('/','_')]||{})[c],ro,{w:'54px',re:1})}</td>`).join('')+'<td></td>').join('')}<td></td><td></td></tr>`;
      const rows=PIG_TIMES.map((tm,k)=>{const x=(D.xr||{})[k]||{};return `<tr><td>${tm}</td><td>${inp(id,`doc.xr.${k}.date`,x.date,ro,{w:'90px'})}</td>${ILLUM.map(il=>{const key=il.replace('/','_');const v=x[key]||{};const de=dE(v,ref[key]);return ['L','a','b'].map(c=>`<td>${inp(id,`doc.xr.${k}.${key}.${c}`,v[c],ro,{w:'54px',re:1})}</td>`).join('')+`<td class="${de>1?'de-bad':''}">${isNaN(de)?'':de.toFixed(2)}</td>`;}).join('')}<td>${inp(id,`doc.xr.${k}.sheen`,x.sheen,ro,{w:'54px'})}</td><td>${inp(id,`doc.xr.${k}.xrite`,x.xrite,ro,{w:'90px'})}</td></tr>`;}).join('');
      h+=tbl(head,refRow+rows,'df-xr')+`<div class="df-hint">ΔE = √(ΔL² + Δa² + Δb²) so với master; tô đỏ khi ΔE &gt; 1.0.</div>`;
    }
  });
  h+=secH('VI. APPENDIX – KCMA TEST REQUIREMENTS (Paint Supplier to Perform)');
  h+=tbl(['Stt','Test criteria / Tiêu chí','Test method / Phương pháp','Requirements / Yêu cầu','Result / Kết quả','Ghi chú'],KCMA.map((c,k)=>{const r=D.kcma[k]||{};return `<tr class="km-row ${r.r==='F'?'row-fail':r.r==='P'?'row-ok':''}"><td class="km-n">${k+1}</td><td class="km-t"><b>${esc(c[0])}</b></td><td class="km-m" data-q="${esc(c[2])}">${esc(c[1])}</td><td class="km-q">${esc(c[2])}</td><td class="km-r">${ro?`<span class="df-res ${r.r==='P'?'pass':r.r==='F'?'fail':'none'}">${r.r==='P'?'Pass':r.r==='F'?'Fail':'—'}</span>`:`<div class="ppf km-seg">${[['P','Pass','pass'],['F','Fail','fail']].map(([v,l,c])=>`<button type="button" class="ppf-b ${c} ${r.r===v?'on':''}" onclick="dfSet('${id}','doc.kcma.${k}.r','${r.r===v?'':esc(v)}',1)">${l}</button>`).join('')}</div>`}</td><td class="km-x">${inp(id,`doc.kcma.${k}.note`,r.note,ro,{ph:'Ghi chú'})}</td></tr>`;}).join(''));
  h+=kv([[['Sample approval / Ký mẫu (pcs)',inp(id,'doc.approval.qty',D.approval.qty,ro,{w:'70px'})],['Đã ký mẫu',ro?(D.approval.signed?'✔ Đã ký':'Chưa'):`<input type="checkbox" ${D.approval.signed?'checked':''} onchange="dfSet('${id}','doc.approval.signed',this.checked)">`]]]);
  h+=`<div class="df-hint">Sau khi tất cả các yêu cầu đều ĐẠT thì thông tin cho Fabuwood.</div><div class="df-lbl">Ghi chú</div>${txt(id,'doc.note',D.note,ro)}`;
  return h+conclHtml(ins,ro);
}
function finHtml(ins,ro){
  const id=ins.id,D=ins.doc,H=D.header,P='doc.header.',f=k=>inp(id,P+k,H[k],ro);
  let h=`<div class="df-box df-hint">VHG chưa gửi mẫu báo cáo Final / Đóng gói — form đề xuất theo AQL G-II và control plan "Preparation before packing".</div>`;
  h+=kv([[['Ngày',f('date')],['Nhà máy',f('factory')],['Khách hàng',f('customer')]],[['Inspection level',f('level')],['AQL Major',f('aqlMa')],['AQL Minor',f('aqlMi')]],[['QC Inspector',f('inspector')],['',''],['','']]]);
  h+=secH('I. KIỂM FINAL THEO PO LINE (AQL)');
  h+=dirRowsTbl(ins,ro,'doc.rows',DIR_COLS);
  h+=secH('II. ĐÓNG GÓI / PACKING');
  ins.checklistItems.forEach((_,k)=>h+=itemCard(ins,k,ro));
  h+=secH('III. ẢNH LỖI');
  h+=tbl(['#','Mô tả lỗi','Ảnh',''],(D.defects||[]).map((d,k)=>`<tr><td>${k+1}</td><td>${inp(id,`doc.defects.${k}.t`,d.t,ro)}</td><td>${phBlock(id,`doc.defects.${k}.photos`,d.photos,ro)}</td><td>${ro?'':`<button type="button" class="btn btn-outline btn-sm" onclick="dfDel('${id}','doc.defects',${k})">✕</button>`}</td></tr>`).join('')||`<tr><td colspan="4" class="df-empty">—</td></tr>`)+(ro?'':`<button type="button" class="btn btn-outline btn-sm" onclick="dfAdd('${id}','doc.defects','{&quot;t&quot;:&quot;&quot;,&quot;photos&quot;:[]}')">+ Thêm ảnh lỗi</button>`);
  h+=`<div class="df-lbl">Ghi chú</div>${txt(id,'doc.note',D.note,ro)}`;
  return h+conclHtml(ins,ro);
}
function docHtml(ins,ro){
  const t=TYPES[ins.type];
  const head=`<div class="df-head"><div><div class="df-title">${esc(t.title)}</div><div class="df-hint" style="font-style:italic">${esc(t.name)} · Mẫu: <b>${esc(t.doc)}</b>${ins.type==='PLY'||ins.type==='WW'?' · Lần ban hành 01':''}</div></div></div>`;
  return head+({PLY:plyHtml,WW:wwHtml,DIR:dirHtml,PIG:pigHtml,FIN:finHtml}[ins.type])(ins,ro);
}
function poInfoBlock(ins){
  const ids=ins.pos&&ins.pos.length?ins.pos:[ins.poId];
  const open=(()=>{let v=null;try{v=localStorage.getItem('vhg-poinfo-open')}catch(e){}return innerWidth<=640?v==='1':v!=='0'})();
  const body=ids.map(pid=>{const po=getPO(pid);if(!po)return '';const L=po.lines||[];const dl=daysLeft(po.etd);
    const meta=`<div class="pi-meta">${ids.length>1?`<span><b>${esc(po.id)}</b></span>`:''}<span><i>Nhà máy</i>${esc(po.factory)}</span><span><i>Người mua</i>${esc(po.buyer)}</span><span><i>ETD</i><b style="color:${dl<7?'var(--fail)':'var(--text)'}">${fmtDate(po.etd)}</b> <em style="color:${dl<7?'var(--fail)':'var(--muted)'}">${dLeft(dl)}</em></span></div>`;
    const tot=L.reduce((a,l)=>a+(+l.qty||0),0),unit=[...new Set(L.map(l=>l.unit).filter(Boolean))];
    return meta+`<table class="pi-tbl"><thead><tr><th style="width:28px">#</th><th>Item code</th><th>Product name</th><th style="text-align:right">Quantity</th></tr></thead>
    <tbody>${L.map((l,k)=>`<tr><td>${k+1}</td><td class="pi-code">${esc(l.code)}</td><td>${esc(l.name)}</td><td class="pi-q">${(+l.qty).toLocaleString('vi-VN')} <span>${esc(l.unit||'')}</span></td></tr>`).join('')||'<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:14px">Chưa có PO line</td></tr>'}</tbody>
    ${L.length>1?`<tfoot><tr><td colspan="3">Tổng</td><td class="pi-q">${tot.toLocaleString('vi-VN')} <span>${unit.length===1?esc(unit[0]):''}</span></td></tr></tfoot>`:''}</table>`;}).join('<hr style="border:0;border-top:1px solid var(--line);margin:14px 0">');
  const n=ids.reduce((a,pid)=>a+((getPO(pid)||{}).lines||[]).length,0);
  return `<details class="card pi-card" id="po-info" ${open?'open':''} ontoggle="rememberOpen(this,'vhg-poinfo-open')">
    <summary class="pi-sum">Thông tin PO · ${ids.map(esc).join(', ')} <span>${n} PO line</span></summary>
    <div class="pi-body">${body}</div></details>`;
}
function renderDocForm(id){
  const ins=gi(id);if(!ins)return;
  docSync(ins);
  const I=ins.checklistItems||[],answered=I.filter(i=>i.result).length,total=I.length,pct=total?Math.round(answered/total*100):0;
  document.getElementById('page-title').textContent=`${TYPES[ins.type].name} · ${ins.poId}`;
  document.getElementById('page-sub').textContent=`${TYPES[ins.type].name} · mẫu ${TYPES[ins.type].doc}`;document.getElementById('page-sub').style.fontStyle='italic';
  document.getElementById('header-actions').innerHTML=`<span style="font-size:13px;color:var(--muted)"><strong style="color:var(--text)">${answered}/${total}</strong> đã đánh giá</span>`;
  document.getElementById('page-content').innerHTML=`${poInfoBlock(ins)}<div id="df-root" class="df-root">${docHtml(ins,false)}
    <div class="card" style="margin-top:16px"><div class="check-label">📷 Ảnh hiện trường khác</div>${phBlock(id,'photos',ins.photos,false,'📷 Chụp / tải ảnh')}</div></div>
    <div class="insp-footer"><div class="if-prog"><div class="insp-progress"><strong>${answered}/${total}</strong> đã đánh giá · ${pct}% · Kết luận: <b>${CONCL[ins.doc.conclusion]||'chưa chọn'}</b></div>
      <div class="progress-bar" style="width:200px;margin-top:4px"><div class="progress-fill" style="width:${pct}%"></div></div></div>
      <div class="if-acts" style="display:flex;gap:8px"><button class="btn btn-outline if-print" aria-label="Xem mẫu in" title="Xem mẫu in" onclick="printReport('${id}')">📄<span> Xem mẫu in</span></button><button class="btn btn-outline" onclick="saveDraft('${id}')">Lưu nháp</button><button class="btn btn-primary" onclick="submitInsp('${id}')">Nộp phiếu →</button></div></div>`;
}

// ── overrides ──
const _startInspection1=startInspection;
window.startInspection=function(id){const ins=gi(id);if(ins&&!canEditTask(ins)){return showInspDetail(id);}if(ins&&DOC_TYPES.includes(ins.type)&&!ins.doc){initDoc(ins);if(ins.status==='pending')ins.status='draft';saveDB();}return _startInspection1(id);};
const _renderInspForm1=window.renderInspForm;
window.renderInspForm=function(id){const ins=gi(id);if(ins&&DOC_TYPES.includes(ins.type)){if(!ins.doc)initDoc(ins);return renderDocForm(id);}const r=_renderInspForm1(id);const pc=document.getElementById('page-content');if(ins&&pc&&!document.getElementById('po-info'))pc.insertAdjacentHTML('afterbegin',poInfoBlock(ins));const t=document.getElementById('page-title');if(ins&&t)t.textContent=`${TYPES[ins.type].name} · ${ins.poId}`;return r;};
const _submitInsp1=window.submitInsp;
window.submitInsp=function(id){const ins=gi(id);if(ins&&ins.doc){docSync(ins);saveDB();if(!ins.doc.conclusion){toast('Chọn kết luận (Đạt / Đạt có điều kiện / Không đạt) trước khi nộp','error');return;}}return _submitInsp1(id);};
const _collectPhotos1=collectPhotos;
window.collectPhotos=function(ins){
  const out=_collectPhotos1(ins),D=ins.doc;if(!D)return out;
  const add=(arr,label)=>(arr||[]).forEach(p=>out.push({...p,label}));
  add(D.ppsPhotos,'Approved PPS sample');
  (D.defects||[]).forEach((d,k)=>add(d.photos,'Defect: '+(d.d||d.t||k+1)));
  (D.items||[]).forEach(r=>Object.entries(r.ph||{}).forEach(([s,a])=>add(a,`${r.code} · ${(WW_SHOTS[r.part]||WW_SHOTS['Cánh'])[s]||s}`)));
  Object.entries(D.load||{}).forEach(([i,a])=>add(a,'Chất xếp: '+WW_LOAD[i]));
  (D.improve||[]).forEach(x=>add(x.photos,'Cải tiến: '+x.t));
  if(ins.type==='DIR') Object.entries(D.sec||{}).forEach(([k,s])=>add(s.photos,(DIR_SECTIONS.find(x=>x[0]===k)||[k,k])[1]));
  return out;
};
const _showInspDetail1=window.showInspDetail;
window.showInspDetail=function(id){
  _showInspDetail1(id);
  const ins=gi(id);if(!ins||!ins.doc)return;
  const body=document.getElementById('sp-body');if(!body)return;
  const title=[...body.querySelectorAll('.section-title')].find(e=>e.textContent.trim()==='Checklist');
  if(title){let n=title.nextElementSibling;while(n&&n.classList.contains('review-item')){const x=n.nextElementSibling;n.remove();n=x;}
    title.textContent=`Phiếu theo mẫu ${TYPES[ins.type].doc}`;title.insertAdjacentHTML('afterend',`<div class="df-root df-ro">${docHtml(ins,true)}</div>`);}
  const b=body.querySelector('button:is([onclick^="printReport"],[data-vhg-onclick^="printReport"])');if(b)b.textContent=`📄 Xuất PDF (${TYPES[ins.type].doc})`;
};
const _printReport1=printReport;
window.printReport=function(insId){
  const ins=gi(insId);if(!ins||!ins.doc)return _printReport1(insId);
  docSync(ins);
  const t=TYPES[ins.type],u=getUser(ins.assignedTo);
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>${esc(t.doc)} · ${esc(ins.id)}</title><style>${DF_PRINT_CSS}</style></head><body>
  <table class="ph"><tr><td style="width:62%"><div class="co">VIET HONG EXPORT - IMPORT JOINT STOCK COMPANY</div><div>CÔNG TY CỔ PHẦN XUẤT NHẬP KHẨU VIỆT HỒNG · VHG LIVING FURNITURE</div></td>
  <td style="text-align:right"><div class="rt">${esc(t.title)}</div><div>Số hiệu: <b>${esc(t.doc)}</b></div><div>Lần ban hành: 01</div><div>Phiếu: ${esc(ins.id)} · PO ${esc(ins.poId)}</div></td></tr></table>
  <div class="df-root df-ro df-print">${docHtml(ins,true).replace(/^<div class="df-head">[\s\S]*?<\/div><\/div><\/div>/,'')}</div>
  <table class="sig"><tr><td>QC Inspector<br><br><br>${esc(u.name)}</td><td>QA Lead / Trưởng QA-QC<br><br><br>${ins.status==='approved'?'Mr. Tín':''}</td><td>Factory / Nhà máy<br><br><br>&nbsp;</td></tr></table>
  </body></html>`;
  const w=window.open('','_blank');w.document.write(html);w.document.close();printWhenReady(w,300);
};

// ── styles ──
const DF_CSS=`.df-root{max-width:1180px;padding-bottom:90px}.df-ro{padding-bottom:0}.df-head{display:flex;justify-content:space-between;align-items:flex-start;padding:14px 16px;border:1px solid var(--border,#e3e9f1);border-radius:12px;background:var(--card,#fff);margin-bottom:12px}.df-title{font-weight:700;font-size:15px}.df-hint{font-size:11.5px;color:var(--muted)}
.df-sec{font-weight:700;font-size:13.5px;margin:20px 0 8px;padding:6px 10px;border-left:3px solid var(--accent,#0d9488);background:var(--bg2,rgba(13,148,136,.06));border-radius:4px}
.df-scroll{overflow-x:auto;margin-bottom:8px}.df-tbl{width:100%;border-collapse:collapse;font-size:12.5px;background:var(--card,#fff)}.df-tbl th,.df-tbl td{border:1px solid var(--border,#e3e9f1);padding:5px 7px;vertical-align:top;text-align:left}.df-tbl th{background:var(--bg2,#f6f8fb);font-weight:600;font-size:11.5px}
.df-kv th{width:170px;color:var(--muted)}.df-tbl .df-in{padding:4px 6px;font-size:12.5px;min-width:0}.df-tbl input.df-in{width:100%}.df-tbl select.df-in{width:auto}
.df-val{font-weight:500}.df-pre{white-space:pre-wrap}.df-box{border:1px solid var(--border,#e3e9f1);border-radius:10px;padding:10px 12px;margin:8px 0;background:var(--card,#fff)}
.df-item{border:1px solid var(--border,#e3e9f1);border-radius:10px;padding:10px 12px;margin-bottom:8px;background:var(--card,#fff)}.df-item.st-pass{border-left:4px solid #16a34a}.df-item.st-fail{border-left:4px solid #dc2626}.df-item.st-pending{border-left:4px solid #d97706}.df-item.st-na{border-left:4px solid #9ca3af}
.df-item-h{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.df-item-t{flex:1;min-width:240px}.df-item-r{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.df-spec{font-size:11.5px;color:var(--muted);margin-top:2px}
.df-item-f{display:flex;gap:10px;align-items:flex-start;margin-top:8px;flex-wrap:wrap}.df-item-f>input{flex:1;min-width:180px}.df-note{font-size:12px;color:var(--muted)}
.df-fail{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;padding:8px;border-radius:8px;background:rgba(220,38,38,.06)}.df-fail.ro{font-size:12px;color:#b91c1c}.df-fail input{flex:1;min-width:160px}
.ppf{display:inline-flex;border:1px solid var(--border,#d5dfec);border-radius:8px;overflow:hidden}.ppf-b{border:0;background:var(--card,#fff);padding:6px 11px;font-size:12px;font-weight:600;cursor:pointer;color:var(--muted);border-right:1px solid var(--border,#d5dfec)}.ppf-b:last-child{border-right:0}
.ppf-b.pass.on{background:#16a34a;color:#fff}.ppf-b.fail.on{background:#dc2626;color:#fff}.ppf-b.pending.on{background:#d97706;color:#fff}.ppf-b.na.on{background:#6b7280;color:#fff}
.df-res{display:inline-block;font-weight:700;font-size:12px;padding:2px 8px;border-radius:20px;background:#eef1f5;color:#64748b}.df-res.pass{background:#dcfce7;color:#15803d}.df-res.fail{background:#fee2e2;color:#b91c1c}.df-res.pending{background:#fef3c7;color:#b45309}
.df-ph{display:flex;flex-direction:column;gap:6px}.df-lab{display:inline-flex;align-items:center;gap:3px;font-size:12px;margin-right:4px}.df-lbl{font-weight:600;font-size:12.5px;margin:12px 0 4px}.df-ol{margin:4px 0 8px 18px;font-size:13px;line-height:1.7}.df-empty{text-align:center;color:var(--muted)}
.df-ww td.cc{text-align:center;padding:2px}.ww-c{width:26px;height:24px;border:1px solid var(--border,#d5dfec);border-radius:5px;background:var(--card,#fff);font-weight:700;cursor:pointer;display:inline-block;line-height:22px}.ww-c.P{color:#15803d;background:#dcfce7;border-color:#86efac}.ww-c.F{color:#b91c1c;background:#fee2e2;border-color:#fca5a5}
.df-ww th .vt{writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap;font-size:10.5px;display:inline-block;max-height:150px}.row-fail td{background:rgba(220,38,38,.05)}.row-na td{background:rgba(148,163,184,.12)}.row-ok td{background:rgba(22,163,74,.05)}.row-sum td{background:var(--bg2,#f6f8fb)}.row-ref td{background:rgba(13,148,136,.07)}.de-bad{color:#b91c1c;font-weight:700}
.df-mini{font-size:10px;border:1px solid var(--border,#d5dfec);background:transparent;border-radius:4px;padding:1px 4px;cursor:pointer;color:var(--muted)}
.df-det{border:1px solid var(--border,#e3e9f1);border-radius:10px;margin-bottom:6px;background:var(--card,#fff)}.df-det summary{padding:8px 12px;cursor:pointer}.df-shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;padding:8px 12px}.df-shot{border:1px dashed var(--border,#cbd5e1);border-radius:8px;padding:6px}.df-shot-t{font-size:11.5px;font-weight:600;margin-bottom:4px}
.df-concl{margin-top:16px}.df-xr td,.df-xr th{padding:3px 4px;text-align:center}.df-xr input.df-in{text-align:center}
.side-panel .df-root .df-tbl{font-size:11.5px}`;
const DF_PRINT_CSS=`body{font:11px Arial,sans-serif;color:#000;margin:12mm}.ph{width:100%;border-collapse:collapse;border-bottom:2px solid #000;margin-bottom:8px}.ph td{padding:4px;vertical-align:top}.co{font-weight:700;font-size:13px}.rt{font-weight:700;font-size:12px}
.df-tbl{width:100%;border-collapse:collapse;margin:4px 0 8px}.df-tbl th,.df-tbl td{border:1px solid #444;padding:3px 5px;vertical-align:top;text-align:left;font-size:10.5px}.df-tbl th{background:#eee}.df-kv th{width:150px}
.df-sec{font-weight:700;font-size:12px;margin:12px 0 5px;border-bottom:1px solid #000;padding-bottom:2px}.df-item{border:1px solid #999;padding:5px 7px;margin-bottom:5px;break-inside:avoid}.df-item-h{display:flex;justify-content:space-between;gap:10px}.df-spec,.df-hint{font-size:10px;color:#444}.df-item-f{margin-top:4px}
.df-res{font-weight:700}.df-res.pass{color:#15803d}.df-res.fail{color:#b91c1c}.df-res.pending{color:#b45309}.df-pre{white-space:pre-wrap}.df-box{border:1px solid #999;padding:5px 7px;margin:5px 0}.df-lbl{font-weight:700;margin:8px 0 3px}.df-ol{margin:3px 0 6px 16px}
.thumbs{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.thumb{width:120px;height:90px;object-fit:cover;border:1px solid #999}.thumb-del,.thumb-cap{display:none}.thumb-wrap{display:inline-block}
.ww-c{font-weight:700}.ww-c.P{color:#15803d}.ww-c.F{color:#b91c1c}.df-ww th .vt{writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap;font-size:9px}.df-ww td,.df-ww th{padding:2px 3px;text-align:center}
.df-det{border:0}.df-det summary{list-style:none;font-weight:700;margin:6px 0 3px}.df-shots{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}.df-shot{border:1px solid #bbb;padding:3px;break-inside:avoid}.df-shot-t{font-size:9.5px;font-weight:700}
.row-fail td{background:#fde8e8}.row-na td{background:#f1f1f1}.de-bad{color:#b91c1c;font-weight:700}.df-lab{margin-right:4px}.df-fail{font-size:10px;color:#b91c1c}
.sig{width:100%;margin-top:28px;border-collapse:collapse}.sig td{width:33%;text-align:center;vertical-align:top;border-top:1px solid #000;padding-top:4px}
@media print{body{margin:8mm}}`;
(function(){const s=document.createElement('style');s.textContent=DF_CSS;document.head.appendChild(s);})();

// ═══════════════ DỮ LIỆU TỪ vhg-qc.html ═══════════════
// (prototype portData demo master data removed — POs/users come from the server)

function seedDocInspections(){
  const iso=s=>new Date(s).toISOString(),ago=h=>new Date(Date.now()-h*3600000).toISOString(),day=n=>new Date(Date.now()+n*86400000).toISOString();
  const base=o=>Object.assign({createdBy:'lead1',photos:[],history:[],followers:[],submittedAt:null,checklistItems:null},o);
  const setRes=(ins,map)=>ins.checklistItems.forEach(it=>{const m=map[it.id];if(m){Object.assign(it,typeof m==='string'?{result:m}:m);}});
  const plyFill=(ins,h,checks,defects,dev,req,concl)=>{initDoc(ins);Object.assign(ins.doc.header,h);setRes(ins,checks);ins.doc.defects=defects.map(([d,qty,sev])=>({d,qty,sev,photos:[]}));ins.doc.deviations=dev;ins.doc.requirement=req;ins.doc.conclusion=concl;};
  const okP={dimW:{result:'pass',value:'W2440 mm'},dimD:{result:'pass',value:'W1220 mm'},square:{result:'pass',value:'Đạt'},thick:{result:'pass',value:'12.15 – 12.24 mm'},moist:{result:'pass',value:'8.3 – 10%'},gloss:{result:'pass',value:'33.4% – 35.9%'},density:{result:'pass',value:'755 kg/m³'},adh:{result:'pass',value:'5B'},front:'pass',back:'pass',plies:'pass',pps:'pass'};
  const out=[];
  // 11B Woodaxis 56191 — theo REPORT - WOODAXIS - PLYWOOD PO.56191
  const p1=base({id:'INS-PLY-56191',type:'PLY',poId:'PO-56191',assignedTo:'qc4',dueDate:day(-4),status:'submitted',submittedAt:ago(26),followers:['mer1']});
  plyFill(p1,{reportNo:'VHGLF 11092026',factoryFull:'CAMBODIAN WOODAXIS WOOD INDUSTRY CO., LTD.',product:'Plywood Panel - Veneer Birch D+\n胶合板-桦木饰面',itemNo:'Plywood 1/2": 2 side UV clear',poNumber:'56191',dimension:'W2440 x D1220 x H12 mm',weight:'27 kg / 59.5 lbs',qty:1050,sampling:300,inspectors:'Mr Ngọc, Thùy Yên',uv:PLY_UV[3]},okP,
    [['Veneer peeling / delamination at both ends 木皮板两端出现起皮、脱胶现象',4,'major'],['Uneven repair and filling at wood knots 木材节疤处的修补和填补不平整',4,'major'],['Black spots on the panel surface 板材表面出现黑色斑点',4,'minor']],
    'Dead knots exceeding the standard – surface B (Standard: 2 knots with a maximum diameter of 7 mm / Actual: 2 knots with a diameter of 9 mm) 死结数量超过标准\nUV coating on both sides (Requirement: 1 side) 双面UV涂层（要求：单面）','Discuss the actual status of the order with the customer.\n与客户讨论订单的实际状态','cond');
  out.push(p1);
  const p2=base({id:'INS-PLY-55672',type:'PLY',poId:'PO-55672',assignedTo:'qc3',dueDate:iso('2026-09-22'),status:'approved',submittedAt:iso('2026-09-22T17:00'),approvedAt:iso('2026-09-23T09:00')});
  plyFill(p2,{reportNo:'VHGLF 22092026',factoryFull:'CAMBODIAN RONGPENG WOOD INDUSTRY CO., LTD.',product:'Plywood Panel - Veneer Birch D+\n胶合板-桦木饰面',itemNo:'Plywood 1/2" UV clear',poNumber:'55672',dimension:'W2443 x D1223 x H12 mm',weight:'27 kg / 59.5 lbs',qty:1050,sampling:525,inspectors:'Văn Sử, Thùy Yên, Mr. Kent',uv:PLY_UV[3]},
    {...okP,dimW:{result:'pass',value:'W2452 mm'},dimD:{result:'pass',value:'W1232 mm'},thick:{result:'pass',value:'11.8 – 12 mm'},moist:{result:'pass',value:'9.2 – 9.3%'},gloss:{result:'pass',value:'30.3% – 39.9%'},density:{result:'pass',value:'760 kg/m³'}},
    [['Defects Dent 凹痕 — requested factory repair and recheck',4,'major'],['Defects putty 腻子 — requested factory repair and recheck',2,'minor']],'Dead knots exceeding the standard – surface B (Standard: 2 knots, max Ø7 mm / Actual: 2 knots Ø9 mm)\nUV coating on both sides (Requirement: 1 side)','Discuss the actual status of the order with the customer.','cond');
  out.push(p2);
  // 11A Hàng trắng Cont 2 — theo QC REPORT HÀNG TRẮNG - CONT 2
  const naC=['DS GD W1542','DS GD W1842','DS GD W2418'];
  const w1=base({id:'INS-WW-C2',type:'WW',poId:'PO-4200017234',pos:['PO-4200017234','PO-4200017236'],assignedTo:'qc2',dueDate:iso('2026-09-16'),status:'approved',submittedAt:iso('2026-09-16T18:00'),approvedAt:iso('2026-09-17T10:00')});
  initDoc(w1);Object.assign(w1.doc.header,{date:'15-16/09/2026',factory:'Vỹ Thành',po:'4200017234 4200017236'});
  w1.doc.items.forEach(r=>{if(naC.includes(r.code)){r.kl='N/A';r.slkiem='';r.dg='Chưa kiểm tra do chất hàng từ trước';}else{r.crit=WW_CRIT.map((_,j)=>j<12?'P':'');r.kl='Passed';}});
  const sk={'DS GD B15':20,'DS GD B24':[80,32],'DS GD B30':[80,50],'DS GD BLB48/51':[8,8],'DS GD DB21-MK1':32,'DS GD DB21-MK2':20,'DS GD DB36-2':13,'DS GD TP30':32,'GD WP-BASE':50,'DS GD W2142':13,'DS GD W2430':50,'DS GD W2742':32,'DS GD W3015':32,'DS GD W3024':32,'DS GD W3036':80,'DS GD W3318':32,'DS GD W3624':50,'DS GD WBC3630':8,'DS GD WDC2442':13};
  w1.doc.items.forEach(r=>{const v=sk[r.code];if(v==null)return;r.slkiem=Array.isArray(v)?(r.part==='Mặt hộc'?v[1]:v[0]):v;});
  w1.doc.improve=['Bo cạnh không đạt (bản vẽ yêu cầu R3)','Định hình tấm trung tâm sai làm khe hở lắp ráp mặt kéo lớn và không đều','Chà nhám chưa đạt — còn nguyên vết bóng UV (rủi ro bám dính)','Chà nhám mất lớp lót — lộ nền','Mặt hộc cao thấp đố — tấm trung tâm lớn từ 6.4–6.8 mm (bản vẽ 5.9 mm)','Cạnh xước nhám','Cấn móp','Chà nhám không kỹ lộ vết trám trét'].map(t=>({t,photos:[]}));
  w1.doc.note='* Đánh dấu ✔ nếu ĐẠT và x nếu KHÔNG ĐẠT\n* Các điểm cần cải tiến đã thống nhất với VỸ THÀNH và sẽ khắc phục cho các đợt sau (từ Cont 2)\n* Ưu tiên chất xếp đồng bộ để dễ dàng kiểm đếm và giao nhận\n* Sản phẩm chuyển về VHGI thực hiện công đoạn lót AC và sơn bóng, tiếp tục theo dõi chất lượng đến lúc xuất hàng';
  w1.doc.conclusion='cond';docSync(w1);out.push(w1);
  out.push(base({id:'INS-WW-C2B',type:'WW',poId:'PO-4200017236',codes:naC,assignedTo:'qc2',dueDate:day(0),status:'pending',note:'3 mã chưa kiểm tại Vỹ Thành do chất hàng từ trước — kiểm tại VHGI trước khi lót AC.'}));
  // 11D Pigment Galaxy Dove — theo QC REPORT- UYLAN DOOR TRIAL
  const pg=base({id:'INS-PIG-DOVE',type:'PIG',poId:'PO-4200017234',assignedTo:'qc1',dueDate:day(0),status:'draft',followers:['mer1']});
  initDoc(pg);Object.assign(pg.doc.header,{start:'13/10/2026',doorStyle:'GALAXY',customer:'FABUWOOD',color:'DOVE',preparedBy:'D.Ly',vendor:'Uylan (door trial)',code:'DS GD',standard:'FBW DOVE',masterNo:'01',processSheet:'VVT-PS-DOVE-01',substrate:'Birch · MDF panel',created:'20/10/2026'});
  pg.doc.steps.forEach((s,i)=>{s.ok=i<7;s.date=['13/10/2026','14/10/2026','20/10/2026','22/10/2026','24/10/2026','28/10/2026','28/10 → 04/11','','',''][i];});
  const pv={ww0:'8.6',uv0:'5B',uv1:'5B',uv2:'2.6',primer0:'5B',primer1:'4.1',primer2:'3.9',top0:'5B',top1:'6.2',top2:'5.8'};
  pg.checklistItems.forEach(it=>{if(it.sec==='fg')return;it.result='pass';it.by='D.Ly';if(pv[it.id])it.value=pv[it.id];if(it.kind==='lab')it.lab={L:'78.6',a:'1.1',b:'6.9'};});
  const REF={'D65_10':{L:78.42,a:1.12,b:6.85},'F02_10':{L:78.91,a:0.38,b:7.62},'A10':{L:79.64,a:2.31,b:8.44}};pg.doc.ref=JSON.parse(JSON.stringify(REF));
  [[.05,.02,.04],[.12,.03,.07],[.18,.05,.1],[.22,.06,.13],[.26,.07,.15],[.29,.08,.18],[.31,.08,.2],[.33,.09,.21]].forEach((dv,i)=>{const x={date:i<2?'28/10/2026':'',sheen:String(29+(i%3)),xrite:'Ci64 #VHG-02'};Object.keys(REF).forEach((il,k)=>{const r=REF[il];x[il]={L:(r.L-dv[0]*(1+k*.1)).toFixed(2),a:(r.a+dv[1]).toFixed(2),b:(r.b+dv[2]*(1+k*.05)).toFixed(2)};});pg.doc.xr[i]=x;});
  pg.doc.kcma.forEach((r,i)=>{if(i<3){r.r='P';r.note='VVT lab report #K-2610-118';}});
  out.push(pg);
  out.push(base({id:'INS-DIR-96-TODAY',type:'DIR',poId:'PO-48150',pos:['PO-48150','PO-48151','PO-48153'],assignedTo:'qc1',dueDate:day(0),status:'pending'}));
  out.push(base({id:'INS-FIN-48151',type:'FIN',poId:'PO-48151',pos:['PO-48150','PO-48151','PO-48153'],assignedTo:'qc1',dueDate:day(3),status:'pending'}));
  return out;
}
function dir96(ins,fail){
  initDoc(ins);
  Object.assign(ins.doc.header,{mode:'Inline',factory:'#96',date:'2026-11-03',customer:'Fabuwood',color:'TIMBER',supplier:'VVT',collection:'Door',reportedBy:'D.Ly',approvedBy:'Mr. Tín'});
  ins.doc.rows=[['PO 48151','Door','DS GTI VSD30',28,0],['PO 48153','Door','DS GTR DB18',56,0],['PO 48150','Frame','AF TIMBER DB24',140,3],['PO 48150','Frame','AF TIMBER DB18',120,3],['PO 48150','Frame','AF TIMBER B33',100,2],['PO 48150','Frame','AF TIMBER B15',100,2],['PO 48150','Frame','AF TIMBER B09FD',110,3]]
    .map(([po,desc,code,qo,ma])=>({po,desc,code,qo,qi:12,cr:0,ma:fail?ma:0,mi:0,rj:fail?ma:0,rm:'Inline'}));
  ins.doc.material='Birch, White Oak';
  ins.checklistItems.forEach((it,k)=>{it.result=fail&&k===3?'fail':'pass';if(fail&&k===3){it.severity='major';it.failDesc='Hairline, pinholes trên frame AF TIMBER sau topcoat';it.note='13/60 pcs mẫu';}});
  ins.doc.sec={moist:{cap:'PO 48151 DS GTI, PO 48153 DS GTR',photos:[]},dim:{cap:'PO 48151 DS GTI VSD30, PO 48153 DS GTR DB18 · PO 48150 AF TIMBER DB24 / DB18',photos:[]},finish:{cap:'PO 48150 AF TIMBER',photos:[]},topcoat:{cap:'PO 48150 AF TIMBER',photos:[]},color:{cap:'Color comparison with the master sample',photos:[]}};
  ins.doc.defects=fail?['PO 48150 AF TIMBER DB24 Hairline, Pinholes 3/12 Pcs','PO 48150 AF TIMBER DB18 Cracks, Pinholes 3/12 Pcs','PO 48150 AF TIMBER B33 Hairline, Pinholes 2/12 Pcs','PO 48150 AF TIMBER B15 Hairline, 2/12 Pcs','PO 48150 AF TIMBER B09FD Hairline, Pinholes 3/12 Pcs'].map(t=>({t,photos:[]})):[];
  ins.doc.conclusion=fail?'fail':'pass';
  ins.doc.note=fail?'Frame AF TIMBER (PO 48150) có hairline/pinholes sau topcoat 13/60 pcs mẫu — cần xưởng #96 xử lý chà sửa, sơn lại và kiểm lại toàn lô.':'';
}
const _ensureDB1=ensureDB;
window.ensureDB=function(){
  _ensureDB1();
  if(!DB||DB._v3) return;
  DB._v3=true;
  const ago=h=>new Date(Date.now()-h*3600000).toISOString();
  DB.inspections.forEach(ins=>{
    if(!DOC_TYPES.includes(ins.type)||ins.doc) return;
    if(['pending'].includes(ins.status)||!ins.checklistItems){ins.checklistItems=null;return;}
    if(ins.id==='INS-001'){ins.pos=['PO-48150','PO-48151','PO-48153'];dir96(ins,true);}
    else if(ins.type==='DIR'){ins.pos=['PO-48150','PO-48151','PO-48153'];dir96(ins,false);ins.doc.header.date='2026-11-02';}
    else if(ins.type==='PLY'){initDoc(ins);ins.checklistItems.forEach(it=>it.result='pass');Object.assign(ins.doc.header,{inspectors:getUser(ins.assignedTo).name});ins.doc.conclusion='pass';}
    else if(ins.type==='WW'){initDoc(ins);ins.doc.items.forEach(r=>{r.crit=WW_CRIT.map((_,j)=>j<12?'P':'');r.kl='Passed';});ins.doc.conclusion='pass';docSync(ins);}
    else if(ins.type==='FIN'){initDoc(ins);const rej=ins.status==='rejected';ins.checklistItems.forEach((it,k)=>it.result=rej&&k>3?null:'pass');if(!rej){const r=ins.doc.rows.find(x=>x.code==='DS GTR DB18');if(r){r.ma=3;r.rj=0;r.rm='Hairline scratches 3 pcs';}ins.doc.defects=[{t:'PO 48153 DS GTR DB18 — Hairline scratches 3/60 pcs',photos:[]}];ins.doc.conclusion='cond';}}
    else if(ins.type==='PIG'){initDoc(ins);}
  });
  const n1=DB.ncrs.find(n=>n.id==='NCR-0311-01');if(n1)n1.checkpointLabel='Finishing stage';
  if(!window.__vhgClientSeed) return; // QA BUG-9 (see ensureDB)
  const have=new Set(DB.inspections.map(i=>i.id));
  seedDocInspections().forEach(ins=>{if(have.has(ins.id))return;ins.history=[{at:ago(120),by:'lead1',action:'assign',to:ins.assignedTo}];if(ins.submittedAt)ins.history.push({at:ins.submittedAt,by:ins.assignedTo,action:'submit'});if(ins.status==='approved')ins.history.push({at:ins.approvedAt,by:'lead1',action:'approve'});DB.inspections.push(ins);});
  const addN=n=>{if(!DB.ncrs.find(x=>x.id===n.id))DB.ncrs.push(Object.assign({photos:[],followers:[],closedAt:null},n));};
  addN({id:'NCR-2609-03',inspId:'INS-WW-C2',poId:'PO-4200017234',checkpointLabel:'Bo cạnh R3 / chà nhám / cao thấp đố',severity:'major',desc:'Hàng trắng Vỹ Thành Cont 2: bo cạnh R3, chà nhám, cao thấp đố — bo lại cạnh R3 theo bản vẽ, chà nhám lại cánh còn vết bóng UV, sửa tấm trung tâm về 5.9 mm. Áp dụng từ Cont 3.',status:'in-progress',createdAt:new Date('2026-09-17T10:00').toISOString(),createdBy:'lead1',disposition:'rework',capaId:'CAPA-002'});
  addN({id:'NCR-2611-02',inspId:'INS-PLY-56191',poId:'PO-56191',checkpointLabel:'IV. Defects — bong veneer, trám mắt gỗ',severity:'major',desc:'Plywood Woodaxis: bong veneer 2 đầu tấm (4 pcs), trám mắt gỗ không phẳng (4 pcs), đốm đen bề mặt (4 pcs). Thay tấm bong veneer, trám lại mắt gỗ phẳng, gửi ảnh từng tấm sau sửa.',status:'in-progress',createdAt:ago(50),createdBy:'lead1',disposition:'repair',capaId:'CAPA-003',followers:['mer1']});
  addN({id:'NCR-2609-01',inspId:'INS-PLY-55672',poId:'PO-55672',checkpointLabel:'IV. Defects — dent / putty',severity:'minor',desc:'Plywood Rongpeng: dent 4 pcs, putty 2 pcs — sửa và gửi ảnh.',status:'closed',createdAt:new Date('2026-09-22T18:00').toISOString(),createdBy:'lead1',closedAt:new Date('2026-09-24T15:00').toISOString(),disposition:'repair'});
  const addC=c=>{if(!DB.capas.find(x=>x.id===c.id))DB.capas.push(c);};
  addC({id:'CAPA-002',ncrId:'NCR-2609-03',poId:'PO-4200017234',why1:'Dao bo cạnh R3 mòn nên bán kính không đều',why2:'Không có lịch thay dao theo sản lượng',why3:'Tổ trưởng chưa kiểm mẫu đầu ca',why4:'',why5:'',corrective:'Bo lại R3 và chà nhám lại 120 cánh Cont 3',preventive:'Lịch thay dao bo cạnh mỗi 2.000 m + checklist mẫu đầu ca',responsible:'qc2',dueDate:'2026-11-23',status:'open',createdAt:new Date('2026-09-17T10:00').toISOString()});
  addC({id:'CAPA-003',ncrId:'NCR-2611-02',poId:'PO-56191',why1:'Keo dán veneer lô 10/2026 độ nhớt thấp',why2:'NCC đổi nhà cung cấp keo không báo',why3:'',why4:'',why5:'',corrective:'Thay 4 tấm bong veneer, trám lại 4 tấm mắt gỗ, chà phủ 4 tấm đốm đen',preventive:'Thông báo VHG khi đổi NCC keo; test bám dính mỗi lô keo mới',responsible:'qc4',dueDate:'2026-11-27',status:'open',createdAt:ago(50)});
  DB.notifications.push({id:'N-v3-1',to:'lead1',text:'Thùy Yên đã nộp phiếu INS-PLY-56191 (PO-56191) — BM-VHGLF-02',ref:{kind:'insp',id:'INS-PLY-56191'},at:ago(26),read:false,by:'system'});
  DB.notifications.push({id:'N-v3-2',to:'qc1',text:'Mr. Tín giao INS-DIR-96-TODAY (Daily Inline #96) cho bạn',ref:{kind:'insp',id:'INS-DIR-96-TODAY'},at:ago(3),read:false,by:'system'});
};




// ═══════════════ ROUTER (hash) ═══════════════
// #/<trang> cho từng trang trong menu, #/insp/<mã phiếu> cho phiếu đang mở.
// Giữ phiên đăng nhập demo trong sessionStorage để tải lại / mở link không văng ra màn đăng nhập.
// Giao diện mobile của QC dùng #m/... (không đi qua router này).
(function(){
  const KEY='vhg-route-role';
  const allowed=()=>ME?(NAV[ME.role]||[]).map(n=>n.id).concat(['work','more'],['admin','lead'].includes(ME.role)?['reports']:[]):[];
  const parse=h=>{const m=(h||'').match(/^#\/([\w-]+)(?:\/([\w-]+))?/);return m?{page:m[1],id:m[2]}:null};
  let applying=false;
  function setHash(h,replace){if(document.body.classList.contains('m-on')||location.hash===h)return;history[replace?'replaceState':'pushState'](null,'',h)}
  const _nav=navigate;
  window.navigate=navigate=function(page){
    if(ME&&!allowed().includes(page)){if(page&&page!=='dashboard')toast('Bạn không có quyền mở trang này','error');page='dashboard';}
    _nav(page);
    if(ME&&!applying)setHash('#/'+page);
  };
  const _start=window.startInspection;
  window.startInspection=startInspection=function(id){const r=_start(id);if(ME&&!applying&&gi(id))setHash('#/insp/'+id);return r};
  function apply(){
    const r=parse(location.hash);if(!ME||!r||document.body.classList.contains('m-on'))return;
    applying=true;
    try{
      if(r.page==='insp'&&r.id){if(gi(r.id)){if((ME.role==='qc'||(((ME.role==='lead'&&isCreator(gi(r.id)))||ME.role==='admin')&&['pending','draft','rejected'].includes(gi(r.id).status)))&&canEditTask(gi(r.id)))openTask(r.id);else{navigate(CURRENT_PAGE||'dashboard');showInspDetail(r.id);}}else{toast('Không tìm thấy phiếu '+r.id,'error');navigate('dashboard');setHash('#/dashboard',true)}}
      else if(r.page!==CURRENT_PAGE||document.getElementById('page-title').textContent==='')navigate(r.page);
      else navigate(r.page);
      const now=parse(location.hash);if(now&&now.page!=='insp'&&now.page!==CURRENT_PAGE&&!(now.page==='reports'&&CURRENT_PAGE==='dashboard'))setHash('#/'+CURRENT_PAGE,true);
    }finally{applying=false}
  }
  addEventListener('popstate',apply);
  addEventListener('hashchange',apply);
  const _login=window.doLogin;
  window.doLogin=doLogin=function(){
    const target=parse(location.hash);
    _login();
    if(!ME)return;
    try{sessionStorage.setItem(KEY,ME.role+':'+ME.id)}catch(e){}
    if(document.body.classList.contains('m-on'))return;
    if(target){history.replaceState(null,'',target.id?`#/${target.page}/${target.id}`:'#/'+target.page);apply()}
    else setHash('#/'+CURRENT_PAGE,true);
  };
  const _logout=window.doLogout;
  window.doLogout=doLogout=function(){try{sessionStorage.removeItem(KEY)}catch(e){}_logout();history.replaceState(null,'',location.pathname+location.search)};
  
})();


// ═══════════════ TỔNG QUAN + BÁO CÁO (Lead, Admin) ═══════════════
// Báo cáo gộp vào trang Tổng quan dưới dạng tab. #/reports vẫn mở được, vào thẳng tab Báo cáo.
(function(){
  let tab='overview', keep=false, popping=false, switched=false;
  const applyingHash=()=>popping?location.hash:'';
  addEventListener('popstate',()=>{popping=true;setTimeout(()=>popping=false,0)},true);
  const isMgr=()=>ME&&['lead','admin'].includes(ME.role);
  const _nav=navigate;
  window.navigate=navigate=function(page){
    if(page==='reports'&&isMgr()){tab='reports';keep=true;page='dashboard';}
    if(page==='dashboard'&&!keep)tab=(applyingHash()==='#/reports')?'reports':'overview';
    keep=false;
    _nav(page);
    if(CURRENT_PAGE==='dashboard'&&isMgr())decorate();
  };
  function decorate(){
    if(tab==='reports'){renderReports();CURRENT_PAGE='dashboard';document.getElementById('page-title').textContent='Tổng quan';document.getElementById('page-sub').textContent='';}
    const pc=document.getElementById('page-content');
    pc.insertAdjacentHTML('afterbegin',`<div class="tabs" role="tablist" style="margin-bottom:20px"><div class="tab ${tab==='overview'?'active':''}" role="tab" aria-selected="${tab==='overview'}" onclick="dashTab('overview')">Tổng quan</div><div class="tab ${tab==='reports'?'active':''}" role="tab" aria-selected="${tab==='reports'}" onclick="dashTab('reports')">Báo cáo</div></div>`);
    document.querySelectorAll('.nav-item').forEach(el=>el.classList.toggle('active',el.dataset.page==='dashboard'));
    if(!document.body.classList.contains('m-on')){const h=tab==='reports'?'#/reports':'#/dashboard';if(location.hash!==h)history[switched?'pushState':'replaceState'](null,'',h);}
  }
  window.dashTab=t=>{if(t===tab)return;tab=t;keep=true;switched=true;navigate('dashboard');switched=false;};
})();


// Lead / Admin tạo phiếu xong thì mở luôn phiếu vừa tạo
(function(){
  const _create=window.submitCreateInsp;
  window.submitCreateInsp=submitCreateInsp=function(...a){
    const n0=DB.inspections.length;
    const r=_create.apply(this,a);
    if(DB.inspections.length>n0){const id=DB.inspections[DB.inspections.length-1].id;
      if(!document.body.classList.contains('m-on'))history.pushState(null,'','#/insp/'+id);
      showInspDetail(id);}
    return r;
  };
})();


// ═══════════════ ROUTER: chi tiết phiếu / NCR / PO ═══════════════
// Mở chi tiết thì đổi đường dẫn: #/insp/<mã>, #/ncr/<mã>, #/pos/<mã>; đóng panel thì về #/<trang>.
(function(){
  let quiet=false;
  const off=()=>!ME||document.body.classList.contains('m-on');
  const push=h=>{if(off()||quiet)return;if(location.hash!==h)history.pushState(null,'',h);};
  const wrap=(name,after)=>{const o=window[name];const f=function(...a){const r=o.apply(this,a);after(...a);return r;};window[name]=f;return f;};
  showInspDetail=wrap('showInspDetail',id=>push('#/insp/'+id));
  showNCRDetail=wrap('showNCRDetail',id=>push('#/ncr/'+id));
  showPODetail=wrap('showPODetail',id=>push('#/pos/'+id));
  const _close=window.closePanel;
  window.closePanel=closePanel=function(...a){
    const wasOpen=document.getElementById('side-panel')?.classList.contains('open');
    const r=_close.apply(this,a);
    if(wasOpen&&!off()&&!quiet&&/^#\/(insp|ncr|pos)\/[\w-]+/.test(location.hash))history.replaceState(null,'','#/'+(CURRENT_PAGE||'dashboard'));
    return r;};
  function openFromHash(){
    if(off())return;const m=location.hash.match(/^#\/(ncr|pos)\/([\w-]+)/);if(!m)return;
    quiet=true;try{
      if(CURRENT_PAGE!==m[1])navigate(m[1]);
      if(m[1]==='ncr'){if(DB.ncrs.some(n=>n.id===m[2]))showNCRDetail(m[2]);else toast('Không tìm thấy '+m[2],'error');}
      else{if(POS.some(p=>p.id===m[2]))showPODetail(m[2]);else toast('Không tìm thấy '+m[2],'error');}
      history.replaceState(null,'','#/'+m[1]+'/'+m[2]);
    }finally{quiet=false}
  }
  addEventListener('popstate',()=>setTimeout(openFromHash,0));
  const _login=window.doLogin;
  window.doLogin=doLogin=function(...a){const h=location.hash;const r=_login.apply(this,a);if(/^#\/(ncr|pos)\//.test(h)){history.replaceState(null,'',h);openFromHash();}return r;};
})();


// QC mở phiếu được giao (từ thông báo, danh sách…) → nút bắt đầu kiểm tra ngay trong panel
(function(){
  const _show=window.showInspDetail;
  window.showInspDetail=showInspDetail=function(id,...a){
    const r=_show.call(this,id,...a);
    const ins=gi(id),body=document.getElementById('sp-body');
    if(ins&&body&&(isAssignee(ins)||(ME.role==='lead'&&isCreator(ins))||ME.role==='admin')&&['pending','draft','rejected'].includes(ins.status)){
      const dl=daysLeft(ins.dueDate);
      const label=ins.status==='rejected'?'Sửa & nộp lại':ins.status==='draft'?'Tiếp tục kiểm tra':'Bắt đầu kiểm tra';
      body.insertAdjacentHTML('afterbegin',`<div class="card" style="margin-bottom:14px;border-color:var(--primary-line);background:var(--primary-soft)">
        ${ins.status==='rejected'&&ins.rejectReason?`<div style="color:var(--red);font-size:13px;margin-bottom:8px"><b>Lead trả lại:</b> ${esc(ins.rejectReason)}</div>`:''}
        <div style="font-size:13px;color:var(--text-2);margin-bottom:10px">${isAssignee(ins)?'Phiếu được giao cho bạn':'Giao cho '+esc(getUser(ins.assignedTo).name)} · Hạn ${fmtDate(ins.dueDate)} · <span style="color:${dl<0?'var(--red)':dl===0?'var(--amber)':'var(--muted)'};font-weight:${dl<=0?600:400}">${dl<0?`quá hạn ${-dl} ngày`:dl===0?'hôm nay':`${dLeft(dl)}`}</span></div>
        <button class="btn btn-primary" style="width:100%;justify-content:center;height:44px;font-size:15px" onclick="closePanel();startInspection('${id}')">${label} →</button></div>`);
    }
    return r;
  };
})();

// ── form tables: gắn nhãn cột cho từng ô để xếp dọc trên mobile ──
(function(){
  const label=t=>{t.dataset.lbl='1';const hr=t.tHead&&t.tHead.rows[t.tHead.rows.length-1];if(!hr)return;
    const names=[];[...hr.cells].forEach(c=>{const n=(c.innerText||'').replace(/\s+/g,' ').trim();for(let i=0;i<(c.colSpan||1);i++)names.push(n);});
    [...t.tBodies].forEach(b=>[...b.rows].forEach(r=>{let x=0;[...r.cells].forEach(c=>{if(!c.dataset.label&&names[x])c.dataset.label=names[x];if(c===r.cells[0]&&/^\s*\d{1,3}\.?\s*$/.test(c.innerText||''))c.classList.add('df-num');x+=c.colSpan||1;});}));};
  const scan=root=>root.querySelectorAll&&root.querySelectorAll('table.df-tbl:not(.df-kv)').forEach(t=>{if(!t.dataset.lbl||t.querySelector('td:not([data-label])'))label(t);});
  const scan2=()=>document.querySelectorAll('.page-content .tbl-wrap>table:not(.rt):not(.df-tbl)').forEach(t=>{if(!t.tHead)return;t.classList.add('rt');const names=[...t.tHead.rows[0].cells].map(c=>(c.innerText||'').trim());[...t.tBodies].forEach(b=>[...b.rows].forEach(r=>[...r.cells].forEach((c,i)=>{if(!c.hasAttribute('data-label')&&names[i])c.dataset.label=names[i];if(i===r.cells.length-1&&!names[i]&&c.querySelector('button,.btn'))c.classList.add('rt-act');})));});
  new MutationObserver(ms=>{for(const m of ms)if(m.addedNodes.length){scan(document);scan2();break;}}).observe(document.body,{childList:true,subtree:true});
  scan(document);
})();
window.wwPhotos=function(id,k,roF){const ins=gi(id);const r=ins.doc.items[k];if(!r||r.kl==='N/A')return;
  const ro=!!roF;
  const shots=WW_SHOTS[r.part]||WW_SHOTS['Cánh'];const n=Object.values(r.ph||{}).reduce((a,x)=>a+x.length,0);
  openModal(`<div data-ww="${id}|${k}|${ro?1:0}"><div class="modal-title">📷 ${esc(r.code)} · ${esc(r.part)} <span style="font-weight:400;color:var(--muted);font-size:13px">${n} ảnh</span></div>
    <div><div class="df-shots ww-shots">${shots.map((sh,j)=>{const a=(r.ph||{})[j]||[];if(ro&&!a.length)return '';return `<div class="df-shot"><div class="df-shot-t">${j+1}. ${sh}</div>${phBlock(id,`doc.items.${k}.ph.${j}`,a,ro,'📷 Chụp / tải')}</div>`;}).join('')||'<div class="df-hint">Chưa có ảnh.</div>'}</div></div>
    <div class="modal-footer"><button class="btn btn-primary" onclick="closeModal()">Xong</button></div></div>`);};
const _rrDoc=rerenderDoc;window.rerenderDoc=rerenderDoc=function(id){const r=_rrDoc.apply(this,arguments);const m=document.querySelector('#modal-overlay.show [data-ww]');if(m){const [i,k,f]=m.dataset.ww.split('|');if(i===id)wwPhotos(i,+k,+f);}return r;};
// ── MOBILE UX: bottom navigation + ngữ cảnh ──
(function(){
  const PRIMARY={admin:['dashboard','pos','review','ncr'],lead:['dashboard','pos','review','ncr'],qc:['dashboard','inspections','pos','ncr'],mer:['dashboard','po-progress','pos','ncr']};
  const SHORT={dashboard:'Tổng quan',pos:'PO',review:'Duyệt',ncr:'NCR',inspections:'Phiếu','po-progress':'Tiến độ',container:'Container',capa:'CAPA',staff:'Nhân sự'};
  const MORE='<path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  let el=document.getElementById('bnav');
  if(!el){el=document.createElement('nav');el.id='bnav';el.setAttribute('aria-label','Điều hướng chính');document.body.appendChild(el);}
  function badge(id){const n=(NAV[ME.role]||[]).find(x=>x.id===id);if(!n||!n.badge)return '';
    const c=n.badge==='submitted'?visInspections().filter(i=>i.status==='submitted').length:visNCRs().filter(x=>x.status!=='closed').length;return c?`<span class="bn-cnt">${c>99?'99+':c}</span>`:'';}
  window.renderBottomNav=function(){
    if(!ME){el.innerHTML='';return;}
    const all=(NAV[ME.role]||[]).map(n=>n.id);const prim=(PRIMARY[ME.role]||all.slice(0,4)).filter(x=>all.includes(x));
    const rest=all.filter(x=>!prim.includes(x));
    const cur=CURRENT_PAGE;
    el.innerHTML=prim.map(id=>`<button type="button" class="bn-item ${cur===id?'on':''}" ${cur===id?'aria-current="page"':''} onclick="navigate('${id}')"><span class="bn-ic">${ic(NAV_ICON[id]||'file')}${badge(id)}</span><span class="bn-l">${SHORT[id]||id}</span></button>`).join('')
      +(true?`<button type="button" class="bn-item ${rest.includes(cur)||cur==='more'?'on':''}" onclick="navigate('more')"><span class="bn-ic"><svg class="i" viewBox="0 0 24 24">${MORE}</svg></span><span class="bn-l">Thêm</span></button>`:'');
  };
  // nút quay lại trên màn điền phiếu (mobile ẩn bottom nav)
  const backBtn=()=>{const h=document.querySelector('.page-head .ph-t');if(!h)return;let b=document.getElementById('pg-back');
    const need=!!document.querySelector('.insp-footer');if(!need){b&&b.remove();return;}
    if(!b){b=document.createElement('button');b.id='pg-back';b.type='button';b.className='m-back';b.setAttribute('aria-label','Quay lại');b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      b.onclick=()=>{if(history.length>1&&/^#\/insp\//.test(location.hash))history.back();else navigate(ME.role==='qc'?'inspections':'dashboard');};h.parentElement.insertBefore(b,h);}};
  new MutationObserver(()=>backBtn()).observe(document.getElementById('page-content')||document.body,{childList:true});
  const _rs=renderSidebar;window.renderSidebar=renderSidebar=function(){const r=_rs.apply(this,arguments);renderBottomNav();return r;};
  const _nv=window.navigate;window.navigate=navigate=function(){const r=_nv.apply(this,arguments);renderBottomNav();return r;};
  const _lo=window.doLogout;window.doLogout=doLogout=function(){const r=_lo.apply(this,arguments);el.innerHTML='';return r;};
})();
// ── DESKTOP UX: sidebar thu gọn, bàn phím, focus ──
(function(){
  const K='vhg-sb-mini';
  const apply=v=>{document.body.classList.toggle('sb-mini',v);const b=document.getElementById('sb-collapse');if(b){const l=v?'Mở rộng menu':'Thu gọn menu';b.setAttribute('aria-label',l);b.title=l;}};
  let mini=false;try{mini=localStorage.getItem(K)==='1'}catch(e){}apply(mini);
  window.toggleSbMini=()=>{mini=!document.body.classList.contains('sb-mini');apply(mini);try{localStorage.setItem(K,mini?'1':'0')}catch(e){}};
  const _rs2=window.renderSidebar;window.renderSidebar=renderSidebar=function(){const r=_rs2.apply(this,arguments);
    document.querySelectorAll('#sb-nav .nav-item').forEach(n=>{const l=n.querySelector('span:nth-child(2)');if(l){n.title=l.textContent;n.setAttribute('aria-label',l.textContent);}n.setAttribute('role','link');n.tabIndex=0;
      n.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();n.click();}};});
    document.querySelectorAll('#sb-nav .nav-item.active').forEach(n=>n.setAttribute('aria-current','page'));return r;};
  const _nv2=window.navigate;window.navigate=navigate=function(){const r=_nv2.apply(this,arguments);document.querySelectorAll('#sb-nav .nav-item').forEach(n=>n.toggleAttribute('aria-current',n.classList.contains('active')));return r;};
  // Escape: đóng lớp trên cùng (modal → panel → drawer → thông báo)
  document.addEventListener('keydown',ev=>{if(ev.key!=='Escape')return;
    const mo=document.querySelector('#modal-overlay.show');if(mo){closeModal();return;}
    const np=document.querySelector('.notif-pop.show,.notif-pop.open,#notif-pop.show');if(np){np.classList.remove('show','open');return;}
    const sp=document.querySelector('.side-panel.open');if(sp){closePanel();return;}
    const sb=document.querySelector('.sidebar.open');if(sb)toggleSidebar(false);});
  // focus vào modal khi mở, trả focus khi đóng
  let lastFocus=null;const _om=window.openModal;window.openModal=openModal=function(){lastFocus=document.activeElement;const r=_om.apply(this,arguments);
    const box=document.getElementById('modal-box');box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');const t=box.querySelector('.modal-title');if(t){t.id='modal-title';box.setAttribute('aria-labelledby','modal-title');}
    setTimeout(()=>{const f=box.querySelector('textarea,input:not([type=hidden]),select,button:not(.modal-close)');f&&f.focus({preventScroll:true});},30);return r;};
  const _cm=window.closeModal;window.closeModal=closeModal=function(){const r=_cm.apply(this,arguments);if(lastFocus&&document.contains(lastFocus))try{lastFocus.focus({preventScroll:true})}catch(e){}lastFocus=null;return r;};
  // icon-button thiếu tên
  document.querySelectorAll('button').forEach(b=>{if(!b.getAttribute('aria-label')&&!b.textContent.trim()&&b.title)b.setAttribute('aria-label',b.title);});
})();
// Loại báo cáo lên trước Thông tin PO
function dfAutoH(){document.querySelectorAll('#df-root textarea.df-spec').forEach(t=>t.classList.toggle('m-empty',!t.value.trim()));document.querySelectorAll('#df-root textarea').forEach(t=>{const f=()=>{if(!t.offsetParent)return;t.style.height='auto';t.style.height=(t.scrollHeight+2)+'px'};if(!t._ah){t._ah=1;t.addEventListener('input',f);}f();});}
function hoistMode(){setTimeout(dfAutoH,0);document.querySelectorAll('.rq-v > input.df-in').forEach(i=>{if(!i.placeholder)i.placeholder='Kết quả đo'});document.querySelectorAll('.ps-d input:not([placeholder])').forEach(i=>i.placeholder='Ngày');const pi=document.getElementById('po-info'),root=document.getElementById('df-root');if(!pi||!root)return;const m=root.querySelector('.df-mode');if(!m)return;document.querySelectorAll('#page-content > .df-mode').forEach(x=>x.remove());pi.before(m);}
{const _a=window.rerenderDoc;window.rerenderDoc=rerenderDoc=function(){const r=_a.apply(this,arguments);hoistMode();return r};
 const _b=window.renderDocForm||renderDocForm;window.renderDocForm=renderDocForm=function(){const r=_b.apply(this,arguments);hoistMode();return r};}
// Wireframe mobile: tiêu đề trên app bar + mở tìm kiếm
window.mSearchOpen=function(){document.querySelector('.topbar').classList.add('srch');document.getElementById('gsearch').focus();};
{const t=document.getElementById('page-title'),m=document.getElementById('m-ttl');const sync=()=>{m.textContent=t.textContent};new MutationObserver(sync).observe(t,{childList:true,characterData:true,subtree:true});sync();}
// Ẩn ô trống '—' trong danh sách mobile
{const pc=document.getElementById('page-content');new MutationObserver(()=>{pc.querySelectorAll('table.rt td:not(.m-hide)').forEach(td=>{if(td.textContent.trim().replace(/[—\s]/g,'')===''&&!td.querySelector('input,select,button,img,.progress-bar'))td.classList.add('m-hide')})}).observe(pc,{childList:true,subtree:true});}
// ── MOBILE LIST (ListRow giống app Next.js) ──
(function(){
  const TONE={pending:'warn',draft:'neutral',submitted:'info',approved:'ok',rejected:'danger',
    open:'danger','in-progress':'warn',closed:'ok',critical:'danger',major:'warn',minor:'neutral'};
  const SL={pending:'Chờ bắt đầu',draft:'Bản nháp',submitted:'Chờ duyệt',approved:'Đã duyệt',rejected:'Bị trả lại'};
  const NL={open:'Đang mở','in-progress':'Đang xử lý',closed:'Đã đóng'};
  const VL={critical:'Nghiêm trọng',major:'Lớn',minor:'Nhỏ'};
  const pill=(l,t)=>`<span class="ml-pill t-${t||'neutral'}">${l}</span>`;
  const chev='<svg class="ml-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  const e=s=>(window.esc?esc(String(s??'')):String(s??''));
  function row(o){
    return `<button type="button" class="ml-row" onclick="${o.on}">${o.lead!=null?`<span class="ml-lead">${o.lead}</span>`:''}<span class="ml-body"><span class="ml-t"><span class="ml-tt">${o.title}</span>${o.badge||''}</span>${o.sub!=null?`<span class="ml-sub">${o.sub}</span>`:''}${o.meta!=null?`<span class="ml-meta">${o.meta}</span>`:''}</span><span class="ml-trail">${o.trail||''}${chev}</span></button>`;
  }
  function build(on){
    const m=on.match(/^\s*(?:event\.stopPropagation\(\);)?\s*(\w+)\('([^']+)'/);if(!m)return null;
    const [,fn,id]=m;
    if(/Insp|startInspection/.test(fn)){const i=DB.inspections.find(x=>x.id===id);if(!i)return null;const po=getPO(i.poId);const pc=passCount(i.checklistItems);
      const dl=daysLeft(i.dueDate),od=i.dueDate&&dl<0&&!['submitted','approved'].includes(i.status);
      const hasNCR=DB.ncrs.some(n=>n.inspId===i.id&&n.status!=='closed');
      const home=CURRENT_PAGE==='dashboard';
      return row({on,lead:esc((typeInfo(i.type).name||i.type).charAt(0)),title:e(home?i.poId:i.id),
        badge:home?(hasNCR?pill('NCR','danger'):(i.status==='rejected'?pill('Bị trả lại','danger'):'')):pill(SL[i.status]||i.status,TONE[i.status]),
        sub:e(po.product),
        meta:home?(i.status==='submitted'?`${e(getUser(i.assignedTo).name)} · ${timeAgo(i.submittedAt)}`:`${e(po.factory)} · Hạn ${fmtDate(i.dueDate)}${od?` · <b class="c-warn">quá hạn ${-dl} ngày</b>`:''}`)
          :`${e(i.poId)} · Hạn ${fmtDate(i.dueDate)}${od?' · <b class="c-warn">quá hạn</b>':''}${pc.total?` · ${esc(pc.pass)}/${esc(pc.total)}`:''}`,
        trail:home&&['pending','draft','rejected'].includes(i.status)?pill(i.status==='draft'?'Tiếp':i.status==='rejected'?'Sửa':'Làm','brand'):''});}
    if(fn==='showPODetail'){const po=getPO(id);const t=poTrack(po);const S={issue:['Có vấn đề','danger'],none:['Chưa có phiếu','neutral'],progress:['Đang kiểm','info'],done:['Hoàn tất','ok']}[poState(po)];
      const tps=[...new Set(DB.inspections.filter(i=>insPOIds(i).includes(po.id)).map(i=>i.type))];
      return row({on,title:e(po.id),badge:pill(S[0],S[1]),sub:e(po.product)+(tps.length?`<span class="ml-types">${tps.map(t=>`<span class="ml-type" style="${typeVar(t)}">${e(typeName(t))}</span>`).join('')}</span>`:''),
        meta:`${e(po.factory)} · ETD ${fmtDate(po.etd)}${t.dl==null?'':t.dl<0?` · <b class="c-warn">trễ ${esc(-t.dl)} ngày</b>`:t.dl<=7?` · còn ${esc(t.dl)} ngày`:''} · ${esc(t.appr.length)}/${esc(t.ins.length)} phiếu`});}
    if(fn==='showNCRDetail'){const n=DB.ncrs.find(x=>x.id===id);if(!n)return null;
      return row({on,title:e(n.id),badge:pill(VL[n.severity]||n.severity,TONE[n.severity])+(CURRENT_PAGE==='dashboard'?'':pill(NL[n.status]||n.status,TONE[n.status])),sub:e(n.poId)+(n.checkpointLabel?` · ${e(n.checkpointLabel)}`:''),meta:e(n.desc)});}
    if(fn==='showCAPADetail'){const c=(DB.capas||[]).find(x=>x.id===id);if(!c)return null;const cl=c.status==='closed';
      return row({on,title:e(c.id),badge:pill(cl?'Đã đóng':'Đang mở',cl?'ok':'warn'),sub:`${e(c.ncrId||'')} · ${e(c.poId||'')}`,meta:`${e(getUser(c.responsible).name)} · Hạn ${fmtDate(c.dueDate)}`});}
    if(fn==='showLoadDetail'){const l=(DB.loads||[]).find(x=>x.id===id);if(!l)return null;
      return row({on,title:e(l.id),sub:`${e(l.containerNo||'Chưa có số')}`,meta:`${e(l.poId)} · ${fmtDate(l.date)}`});}
    return null;
  }
  let busy=false,raf=0;
  function run(){
    raf=0;const pc=document.getElementById('page-content');if(!pc||busy)return;
    busy=true;
    pc.querySelectorAll('.ml-card').forEach(x=>x.remove());
    pc.querySelectorAll('.m-orig').forEach(x=>x.classList.remove('m-orig'));
    // bảng
    pc.querySelectorAll('table.rt:not(.staff-tbl):not(.rep-type)').forEach(tb=>{
      const trs=[...tb.querySelectorAll('tbody tr:is([onclick],[data-vhg-onclick]):not(.m-more)')];if(!trs.length)return;
      const rows=trs.map(tr=>build(tr.getAttribute('onclick')||tr.getAttribute('data-vhg-onclick')));if(rows.some(r=>!r))return;
      const wrap=tb.closest('.tbl-wrap')||tb;wrap.classList.add('m-orig');
      wrap.insertAdjacentHTML('beforebegin',`<div class="ml-card">${rows.join('')}</div>`);
    });
    // nhóm .task-row / .card[onclick] liên tiếp
    const cards=[...pc.querySelectorAll('.task-row:is([onclick],[data-vhg-onclick]), .card:is([onclick*="showLoadDetail"],[data-vhg-onclick*="showLoadDetail"])')];
    const groups=[];cards.forEach(c=>{const g=groups[groups.length-1];if(g&&g[g.length-1].nextElementSibling===c)g.push(c);else groups.push([c]);});
    groups.forEach(g=>{const rows=g.map(c=>build(c.getAttribute('onclick')||c.getAttribute('data-vhg-onclick')));if(rows.some(r=>!r))return;
      g.forEach(c=>c.classList.add('m-orig'));g[0].insertAdjacentHTML('beforebegin',`<div class="ml-card">${rows.join('')}</div>`);});
    obs.takeRecords();busy=false;
  }
  const obs=new MutationObserver(()=>{if(busy)return;if(!raf)raf=requestAnimationFrame(run);});
  const pc=document.getElementById('page-content');if(pc)obs.observe(pc,{childList:true,subtree:true});
  window.mListRefresh=run;
})();
// Check by: mặc định QC thực hiện, sửa 1 ô → áp cho tất cả
window.dfCheckBy=function(id,v){const ins=gi(id);if(!ins)return;ins.doc=ins.doc||{};ins.doc.checkBy=v;(ins.checklistItems||[]).forEach(it=>{if('by' in it||it.sec!==undefined)it.by=v;});docSync&&docSync(ins);dfSave();rerenderDoc(id);toast&&innerWidth>640&&toast('Đã cập nhật Check by cho tất cả dòng');};
if(!document.getElementById('dl-qc')){const d=document.createElement('datalist');d.id='dl-qc';d.innerHTML=USERS.filter(u=>['qc','lead'].includes(u.role)).map(u=>`<option value="${esc(u.name)}">`).join('');document.body.appendChild(d);}
// Trang "Thêm" (mobile) — giống app Next.js
window.renderMore=function(){
  const RL={admin:'Admin',lead:'Lead QC',qc:'Nhân viên QC',mer:'Merchandiser'};
  const DESC={staff:'Khối lượng việc từng QC',capa:'Hành động khắc phục / phòng ngừa',container:'Lệnh đóng & thông số',reports:'Defect, tỉ lệ đạt, theo loại',
    catalog:'Loại phiếu, tiêu chí, nhà máy',settings:'Cấu hình hệ thống','po-progress':'Tiến độ & ảnh theo PO',inspections:'Phiếu được giao',review:'Phiếu chờ duyệt',pos:'Danh sách PO',ncr:'Vấn đề chất lượng'};
  const LBL={reports:'Báo cáo & thống kê'};
  const PRIM={admin:['dashboard','pos','review','ncr'],lead:['dashboard','pos','review','ncr'],qc:['dashboard','inspections','pos','ncr'],mer:['dashboard','po-progress','pos','ncr']}[ME.role]||[];
  let items=NAV[ME.role].filter(n=>!PRIM.includes(n.id)).map(n=>n.id);
  if(['admin','lead'].includes(ME.role)&&!items.includes('reports')){const i=items.indexOf('container');items.splice(i<0?items.length:i+1,0,'reports');}
  const lab=id=>LBL[id]||(NAV_ALL.find(n=>n.id===id)||{}).label||id;
  const chev='<svg class="ml-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  const row=(t,sub,on,trail,cls='')=>`<button type="button" class="ml-row mo-row ${cls}" onclick="${on}"><span class="ml-body"><span class="ml-t"><span class="ml-tt">${t}</span></span>${sub?`<span class="ml-sub">${sub}</span>`:''}</span><span class="ml-trail">${trail??chev}</span></button>`;
  const u=getUser(ME.id)||{};const dark=document.documentElement.dataset.theme==='dark';
  setPage('Thêm',`
    <div class="mo-card mo-me"><div class="mo-av" style="background:${esc(u.color||'#0b7a6d')}">${esc(u.initials||(ME.name||'?').slice(0,2).toUpperCase())}</div><div><b>${esc(ME.name||u.name||'')}</b><small>${RL[ME.role]||''}</small></div></div>
    ${items.length?`<div class="section-title">Nghiệp vụ</div><div class="mo-card">${items.map(id=>row(esc(lab(id)),DESC[id]||'',`navigate('${id}')`)).join('')}</div>`:''}
    <div class="section-title">Tài khoản</div>
    <div class="mo-card">
      ${row('Giao diện',dark?'Tối':'Sáng','toggleTheme();renderMore()',`<span class="mo-pill">→ ${dark?'Sáng':'Tối'}</span>`)}
      ${row('Đăng xuất','','doLogout()','','mo-out')}
    </div>
    <div class="mo-foot">VHG QC · PWA · build 1.0</div>`);
};
// Phân trang form theo mục (mobile)
window.DF_PG=window.DF_PG||{};
function dfPager(){
  const root=document.getElementById('df-root');if(!root)return;
  root.querySelectorAll(':scope>.dfp-bar,:scope>.dfp-nav').forEach(x=>x.remove());
  root.querySelectorAll('.dfp-hid').forEach(x=>x.classList.remove('dfp-hid'));
  // BUG-16: name every unlabeled field for screen readers (row header / column header / placeholder).
  root.querySelectorAll('select,input:not([type=hidden]),textarea').forEach(el=>{
    if(el.getAttribute('aria-label')||(el.id&&root.querySelector(`label[for="${CSS.escape(el.id)}"]`))) return;
    const td=el.closest('td'), tr=el.closest('tr');
    let t=tr?((tr.querySelector('th')||tr.querySelector('td:not(:has(select,input,textarea))'))?.textContent||''):'';
    if(!t&&td){const tbl=td.closest('table');const h=tbl&&tbl.querySelectorAll('thead th, tr:first-child th')[td.cellIndex];t=h?h.textContent:'';}
    t=(t||el.placeholder||'').replace(/\s+/g,' ').trim();
    if(t) el.setAttribute('aria-label',t.slice(0,90));
  });
  const kids=[...root.children];const groups=[];let cur={t:'Thông tin chung',els:[]};
  kids.forEach(el=>{const sec=el.matches('.df-sec')?el:(el.firstElementChild&&el.firstElementChild.matches('.df-sec')?el.firstElementChild:null);
    if(sec){if(cur.els.length)groups.push(cur);let t=sec.textContent.trim().replace(/^[IVX]+\.\s*/,'').split(/\s*[\/–(]\s*|\s+[\u4e00-\u9fff]/)[0].trim();if(/^KẾT LUẬN/i.test(t))t='Kết luận';t=t.charAt(0)+t.slice(1).toLowerCase();cur={t,els:[el]};}
    else cur.els.push(el);});
  if(cur.els.length)groups.push(cur);
  const SH=[[/^thông tin chung/,'Thông tin'],[/^control plan/,'Công đoạn'],[/^pictures of defect|^ảnh lỗi/,'Ảnh lỗi'],[/^overall inspection/,'Tổng quan'],[/^material/,'Vật liệu'],[/^verify against/,'So mẫu PPS'],[/^defects/,'Lỗi'],[/^overall assessment/,'Đánh giá'],[/^dữ liệu chung/,'Dữ liệu'],[/^hình ảnh/,'Hình ảnh'],[/^chất xếp/,'Chất xếp'],[/cải tiến/,'Cải tiến'],[/^sample making/,'Lưu trình'],[/^white wood/,'Hàng trắng'],[/^uv coating/,'Lót UV'],[/^primer/,'Primer'],[/^topcoat/,'Topcoat'],[/^finished goods/,'Thành phẩm'],[/^appendix/,'Phụ lục'],[/^kiểm final/,'Kiểm theo PO'],[/^đóng gói/,'Đóng gói']];
  groups.forEach(g=>{const l=g.t.toLowerCase();const m=SH.find(([r])=>r.test(l));if(m)g.t=m[1];else if(g.t.length>14)g.t=g.t.slice(0,13).trim()+'…';});
  if(groups.length<2)return;
  const id=CURRENT_INSP;let i=Math.min(DF_PG[id]||0,groups.length-1);
  groups.forEach((g,k)=>g.els.forEach(el=>el.classList.toggle('dfp-hid',k!==i)));
  root.insertAdjacentHTML('afterbegin',`<div class="dfp-bar"><div class="dfp-lbl"><span>Mục ${i+1}/${esc(groups.length)}</span> · ${esc(groups[i].t)}</div><div class="dfp-trk" role="tablist">${groups.map((g,k)=>`<button type="button" role="tab" aria-selected="${k===i}" aria-label="Mục ${k+1}: ${esc(g.t)}" title="${esc(g.t)}" class="dfp-s ${k<i?'done':''} ${k===i?'on':''}" onclick="dfGo(${k})"><i></i></button>`).join('')}</div></div>`);
  root.insertAdjacentHTML('beforeend',`<div class="dfp-nav"><button type="button" class="btn btn-outline" ${i===0?'disabled':''} onclick="dfGo(${i-1})">‹ Trước</button><span>${i+1}/${esc(groups.length)}</span><button type="button" class="btn ${i===groups.length-1?'btn-outline':'btn-primary'}" ${i===groups.length-1?'disabled':''} onclick="dfGo(${i+1})">Tiếp ›</button></div>`);
  
}
window.dfGo=function(k){DF_PG[CURRENT_INSP]=k;dfPager();dfAutoH();const r=document.getElementById('df-root');if(r){const y=r.getBoundingClientRect().top+scrollY-60;scrollTo({top:Math.max(0,y),behavior:'instant'});}};
{const _h=hoistMode;hoistMode=function(){_h();dfPager();};}
// BUG-19: nhảy tới tiêu chí đầu tiên chưa đánh giá (mở đúng trang "Mục x/N" rồi cuộn tới, tô sáng).
function dfMissingEl(ins){
  // Phiếu theo mẫu: nhóm nút chấm (Pass/Fail…) đầu tiên chưa chọn — chắc chắn hơn dò theo tên tiêu chí.
  const root=document.getElementById('df-root');
  if(root){ const g=[...root.querySelectorAll('.ppf')].find(x=>!x.querySelector('.ppf-b.on')); if(g) return g.closest('.df-item,.check-card,tr,.df-row')||g; }
  const it=(ins.checklistItems||[]).find(i=>!i.result); if(!it) return null;
  const key=String(it.label||'').split(/\s*[·\/(]\s*/)[0].trim().slice(0,40).toLowerCase();
  const scope=document.getElementById('df-root')||document.getElementById('page-content')||document.body;
  if(!key) return null;
  let best=null;
  scope.querySelectorAll('tr,.check-item,.review-item,.df-row,label,td,div').forEach(el=>{
    if(best||el.children.length>40) return;
    if((el.textContent||'').toLowerCase().includes(key)&&!el.querySelector('tr')) best=el.closest('tr')||el;
  });
  return best;
}
function jumpToMissing(id){
  closeModal();
  const ins=gi(id); if(!ins) return;
  const el=dfMissingEl(ins);
  if(!el){ toast('Không tìm thấy vị trí mục còn thiếu — hãy xem các mục chưa chọn kết quả','error'); return; }
  const root=document.getElementById('df-root');
  if(root&&root.contains(el)){
    const top=[...root.children].find(c=>c.contains(el));
    let k=-1,started=false;
    for(const c of root.children){ if(c.matches('.dfp-bar,.dfp-nav'))continue;
      const sec=c.matches('.df-sec')||(c.firstElementChild&&c.firstElementChild.matches('.df-sec'));
      if(sec||!started){ if(sec||k<0)k++; started=true; }
      if(c===top) break; }
    if(k>=0&&root.querySelector('.dfp-bar')) dfGo(k);
  }
  setTimeout(()=>{ el.scrollIntoView({block:'center'}); el.classList.add('miss-hl'); setTimeout(()=>el.classList.remove('miss-hl'),2500); },50);
}
// Tìm PO trong modal tạo phiếu
window.poPick=function(q,focus){
  const l=document.getElementById('ci-po-l'),sel=document.getElementById('ci-po');if(!l||!sel)return;
  const N=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
  const cur=POS.find(p=>p.id===sel.value);
  if(focus&&cur&&q===`${cur.id} — ${cur.product}`)q='';
  const t=N(q).trim().split(/\s+/).filter(Boolean);
  const res=POS.filter(p=>{const h=N(`${p.id} ${p.product} ${p.factory} ${p.buyer}`);return t.every(w=>h.includes(w));}).slice(0,8);
  l.innerHTML=res.length?res.map(p=>`<button type="button" class="po-pick-i ${p.id===sel.value?'on':''}" onmousedown="event.preventDefault()" onclick="poPickSet('${esc(p.id)}')"><b>${esc(p.id)}</b><span>${esc(p.product)}</span><small>${esc(p.factory)} · ETD ${fmtDate(p.etd)}</small></button>`).join(''):`<div class="po-pick-e">Không tìm thấy PO</div>`;
  l.hidden=false;
};
window.poPickSet=function(id){const sel=document.getElementById('ci-po'),q=document.getElementById('ci-po-q'),l=document.getElementById('ci-po-l');const p=POS.find(x=>x.id===id);if(!p||!sel)return;sel.value=id;sel.dispatchEvent(new Event('change'));q.value=`${p.id} — ${p.product}`;l.hidden=true;q.blur();};
{const _o=window.openCreateInsp;window.openCreateInsp=openCreateInsp=function(){const r=_o.apply(this,arguments);const sel=document.getElementById('ci-po'),q=document.getElementById('ci-po-q');if(sel&&q){const p=POS.find(x=>x.id===sel.value);if(p)q.value=`${p.id} — ${p.product}`;}return r;};}
// Phiếu chỉ xem (mobile): mỗi dòng bảng dài thu thành 1 dòng tóm tắt, bấm để mở
window.roCompact=function(root){
  if(!root)return;
  root.querySelectorAll('table.df-tbl:not(.df-kv)').forEach(tb=>{
    const hd=[...tb.querySelectorAll('thead th')].map(th=>th.textContent.trim());if(hd.length<6||tb.querySelector('.cp-row,.pg-st,.rq-row,.km-row'))return;
    tb.classList.add('ro-tb');
    tb.querySelectorAll('tbody tr:not(.row-sum)').forEach(tr=>{
      const td=[...tr.children];if(td.length<6||tr.querySelector('.ro-sum'))return;
      const tx=i=>(td[i]?td[i].textContent.trim():'');
      const no=/^\d+$/.test(tx(0))?tx(0):'';const st=no?1:0;
      const title=[tx(st),tx(st+1)].filter(Boolean).join(' · ');
      const sub=[st+2,st+3].filter(i=>i<td.length-1&&tx(i)&&tx(i).length<14).map(i=>`${esc(hd[i].split('/').pop().trim().replace(/\s*\(.*?\)/g,'').replace(/^SL /,''))}: <b>${esc(tx(i))}</b>`).join(' · ');
      const last=td[td.length-1],res=last.querySelector('.df-res');
      const nf=td.slice(0,-1).reduce((a,c)=>a+c.querySelectorAll('.ww-c.F,.df-res.fail').length,0);
      const tot=tr.querySelector('.ww-tot b');
      tr.classList.add('ro-cl');
      tr.insertAdjacentHTML('afterbegin',`<td class="ro-sum" data-label=""><span class="ro-no">${no}</span><span class="ro-b"><span class="ro-t">${esc(title)}</span>${sub?`<span class="ro-s">${sub}</span>`:''}</span><span class="ro-tr">${tot?`<span class="ml-pill t-danger">${esc(tot.textContent)} lỗi</span>`:nf?`<span class="ml-pill t-danger">${nf} x</span>`:''}${res?res.outerHTML:''}<svg class="ro-ch" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></span></td>`);
      tr.addEventListener('click',ev=>{if(ev.target.closest('a,button,input,select,.ww-code,img'))return;tr.classList.toggle('ro-op');});
    });
  });
};
{const _sid=window.showInspDetail;window.showInspDetail=function(id){_sid.apply(this,arguments);roCompact(document.querySelector('#sp-body .df-ro'));};}
// ── INIT ── (data + session are restored asynchronously by the bridge)
window.__vhgLegacyLoaded = true; if (window.__vhg) window.__vhg.legacyReady();

/* Auto-size requirement textareas so long descriptions are fully visible (no inner scrolling). */
(function(){
  const fit=t=>{t.style.height='auto';t.style.height=t.scrollHeight+'px';};
  const run=()=>document.querySelectorAll('table.rq-tbl textarea').forEach(t=>{if(t.offsetParent)fit(t);});
  new MutationObserver(()=>requestAnimationFrame(run)).observe(document.documentElement,{childList:true,subtree:true});
  addEventListener('resize',()=>requestAnimationFrame(run));
})();

// ── M1: hardware/browser Back closes the open modal first (instead of the panel behind it / leaving the PWA) ──
(function(){
  let dead=0, deadHref='';
  const isOpen=()=>document.getElementById('modal-overlay').classList.contains('show');
  const _open=openModal, _close=closeModal;
  window.openModal=openModal=function(html){
    const was=isOpen();
    _open(html);
    if(!was) try{history.pushState(Object.assign({},history.state,{vhgModal:1}),'',location.href)}catch(e){}
  };
  window.closeModal=closeModal=function(e){
    const was=isOpen();
    _close(e);
    // Closed by a button: leave the extra history entry in place (going back here could undo a navigation
    // made right after), but mark it so the next Back over it is swallowed.
    if(was&&!isOpen()&&history.state&&history.state.vhgModal){
      try{history.replaceState(Object.assign({},history.state,{vhgModal:0}),'',location.href)}catch(err){}
      dead++; deadHref=location.href;
    }
  };
  addEventListener('popstate',ev=>{
    if(isOpen()){
      ev.stopImmediatePropagation();
      if(typeof CI_RETURN_PO!=='undefined'&&CI_RETURN_PO) cancelCreateInsp(); // back to the PO it came from
      else _close();
      return;
    }
    // Leaving a spent modal entry onto the same page: nothing to re-render.
    if(dead&&location.href===deadHref&&!(ev.state&&'vhgModal' in ev.state)){ dead--; ev.stopImmediatePropagation(); }
  },true);
})();

// ── UX-6: chữ Trung (song ngữ) nhỏ & mờ hơn trên điện thoại — bọc các đoạn CJK trong <span class="zh">.
// Chỉ đổi cách hiển thị; dữ liệu, báo cáo in và giao diện máy tính giữ nguyên.
(function(){
  const CJK=/[　-〿㐀-䶿一-鿿＀-￯]+(?:[\s,，、。:：;；()（）\/·.-]*[㐀-䶿一-鿿＀-￯]+)*/g;
  const SKIP=new Set(['SCRIPT','STYLE','TEXTAREA','OPTION','SELECT','INPUT','TITLE']);
  function wrap(root){
    if(!root||!/[一-鿿]/.test(root.textContent||'')) return;
    const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>{
      const p=n.parentElement; if(!p||SKIP.has(p.tagName)||p.closest('.zh,[contenteditable]')) return NodeFilter.FILTER_REJECT;
      return /[一-鿿]/.test(n.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;}});
    const nodes=[]; while(tw.nextNode()) nodes.push(tw.currentNode);
    nodes.forEach(n=>{
      const t=n.nodeValue; CJK.lastIndex=0; if(!CJK.test(t)) return; CJK.lastIndex=0;
      const frag=document.createDocumentFragment(); let last=0, m;
      while((m=CJK.exec(t))){ if(m.index>last) frag.append(t.slice(last,m.index)); const s=document.createElement('span'); s.className='zh'; s.lang='zh'; s.textContent=m[0]; frag.append(s); last=m.index+m[0].length; }
      if(last<t.length) frag.append(t.slice(last));
      n.replaceWith(frag);
    });
  }
  let pend=new Set(), t=null;
  const flush=()=>{ t=null; const roots=[...pend]; pend.clear(); roots.forEach(wrap); };
  const mo=new MutationObserver(recs=>{ recs.forEach(r=>r.addedNodes.forEach(n=>{ if(n.nodeType===1) pend.add(n); else if(n.nodeType===3&&n.parentElement) pend.add(n.parentElement); })); if(pend.size&&!t) t=requestAnimationFrame(flush); });
  const start=()=>{ ['page-content','side-panel','modal-box'].forEach(id=>{ const el=document.getElementById(id); if(el){ wrap(el); mo.observe(el,{childList:true,subtree:true}); } }); };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
})();

// ── F-1: "Đạt các mục còn trống" ở đầu mỗi phần của phiếu — chỉ điền ô CHƯA chọn, không đè ô đã chấm (Fail giữ nguyên).
(function(){
  const sectionsOf=root=>{ // giống cách dfPager chia phần: mỗi phần bắt đầu ở một .df-sec
    const out=[];let cur=null;
    for(const el of root.children){ if(el.matches('.dfp-bar,.dfp-nav,.df-bulk'))continue;
      const sec=el.matches('.df-sec')?el:(el.firstElementChild&&el.firstElementChild.matches('.df-sec')?el.firstElementChild:null);
      if(sec){cur={sec,top:el,els:[el]};out.push(cur);} else if(cur) cur.els.push(el); }
    return out;
  };
  const emptyGroups=s=>s.els.flatMap(el=>[...el.querySelectorAll('.ppf')]).filter(g=>!g.querySelector('.ppf-b.on')&&g.querySelector('.ppf-b.pass'));
  function addBulk(){
    const root=document.getElementById('df-root'); if(!root) return;
    root.querySelectorAll('.df-bulk').forEach(x=>x.remove());
    sectionsOf(root).forEach((s,k)=>{
      const n=emptyGroups(s).length; if(n<2) return;
      const b=document.createElement('div'); b.className='df-bulk';
      if(s.top.classList.contains('dfp-hid')&&s.top===s.sec) b.classList.add('dfp-hid');
      b.innerHTML=`<button type="button" class="btn btn-outline btn-sm" data-k="${k}" onclick="passSection(this.dataset.k)">✓ Đạt ${n} mục còn trống</button><small>Chỉ điền ô chưa chọn — mục Fail giữ nguyên</small>`;
      s.sec.insertAdjacentElement('afterend',b);
    });
  }
  window.passSection=function(k){
    const root=document.getElementById('df-root'); if(!root) return;
    const s=sectionsOf(root)[+k]; if(!s) return;
    let id=null,n=0;
    emptyGroups(s).forEach(g=>{
      const h=g.querySelector('.ppf-b.pass'), src=h.getAttribute('data-vhg-onclick')||h.getAttribute('onclick')||'';
      const m=/dfSet\('([^']+)','([^']+)'/.exec(src); if(!m) return;
      const ins=gi(m[1]); if(!ins) return; id=m[1]; dset(ins,m[2],'pass'); n++;
    });
    if(!id) return;
    const ins=gi(id); docSync(ins); saveDB(); rerenderDoc(id); toast(`Đã chấm Đạt ${n} mục — kiểm lại mục nào Fail thì đổi`,'success');
  };
  const _dp=dfPager; dfPager=function(){ const r=_dp.apply(this,arguments); addBulk(); return r; };
})();
