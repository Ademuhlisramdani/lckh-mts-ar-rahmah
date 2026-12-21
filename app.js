(() => {
  const cfg = window.LCKH_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const loginView = $("loginView"), appView = $("appView");
  let supabaseClient, currentUser, profile, activities = [], attendance = [];
  const today = new Date().toISOString().slice(0,10);
  $("activityDate").value = today;
  $("reportMonth").value = today.slice(0,7);

  function msg(id, text, error=false){ const el=$(id); el.textContent=text; el.classList.toggle("error",error); }
  function escapeHtml(value=""){ return String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function dateLabel(s){ if(!s) return ""; return new Date(s+"T00:00:00").toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"}); }
  function setPage(name){
    document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));
    $(name+"Page").classList.remove("hidden");
    document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
    $("pageTitle").textContent=({dashboard:"Dashboard",activities:"Input Kegiatan",reports:"Riwayat & Cetak",users:"Data Guru"})[name]||"Dashboard";
    if(name==="reports") loadReport();
    if(name==="users" && profile.role==="admin") loadUsers();
  }
  function monthStart(){ return $("reportMonth").value ? $("reportMonth").value+"-01" : today.slice(0,7)+"-01"; }
  function monthEnd(){ const [y,m]=monthStart().slice(0,7).split("-").map(Number); return new Date(y,m,0).toISOString().slice(0,10); }

  async function loadMonthData(){
    const start=today.slice(0,7)+"-01";
    const end=today.slice(0,7)+"-31";
    const [a,b]=await Promise.all([
      supabaseClient.from("activities").select("*").gte("activity_date",start).lte("activity_date",end).order("activity_date",{ascending:false}).order("created_at",{ascending:false}),
      supabaseClient.from("attendance").select("*").gte("attendance_date",start).lte("attendance_date",end)
    ]);
    if(a.error) throw a.error; if(b.error) throw b.error;
    activities=a.data||[]; attendance=b.data||[];
    $("statActivities").textContent=activities.length;
    $("statDays").textContent=new Set(activities.map(x=>x.activity_date)).size;
    $("statAttendance").textContent=attendance.length;
    $("recentRows").innerHTML=activities.slice(0,8).map(x=>`<tr><td>${escapeHtml(dateLabel(x.activity_date))}</td><td>${escapeHtml(x.activity_name)}</td><td>${escapeHtml(x.quantity||"")}</td><td>${escapeHtml(x.output||"")}</td></tr>`).join("")||'<tr><td colspan="4" class="empty">Belum ada kegiatan.</td></tr>';
  }
  async function loadReport(){
    const start=monthStart(), end=monthEnd();
    const {data,error}=await supabaseClient.from("activities").select("*").gte("activity_date",start).lte("activity_date",end).order("activity_date").order("created_at");
    if(error){msg("activityMessage",error.message,true);return;}
    const {data:att,error:attErr}=await supabaseClient.from("attendance").select("*").gte("attendance_date",start).lte("attendance_date",end).order("attendance_date");
    if(attErr){msg("activityMessage",attErr.message,true);return;}
    const rows = (data || []).map(x => ({
  date: x.activity_date,
  created_at: x.created_at,
  name: x.activity_name,
  quantity: x.quantity,
  output: x.output
}));

(att || []).forEach(x => rows.push({
  date: x.attendance_date,
  created_at: x.created_at,
  name: x.attendance_type === "masuk" ? "Absensi masuk" : "Absensi pulang",
  quantity: "1 Kegiatan",
  output: x.output || "Disiplin"
}));

rows.sort((a, b) => {
  const dateCompare = a.date.localeCompare(b.date);
  if (dateCompare !== 0) return dateCompare;

  return new Date(a.created_at) - new Date(b.created_at);
});
    
$("reportRows").innerHTML = rows.map((x, i) => {
  const isFirst = i === 0 || x.date !== rows[i - 1].date;

  if (isFirst) {
    const total = rows.filter(y => y.date === x.date).length;

    return `<tr>
      <td rowspan="${total}" style="text-align:center;vertical-align:middle;">
        ${escapeHtml(dateLabel(x.date))}
      </td>
      <td>${escapeHtml(x.name)}</td>
      <td>${escapeHtml(x.quantity || "")}</td>
      <td>${escapeHtml(x.output || "")}</td>
    </tr>`;
  }

  return `<tr>
    <td>${escapeHtml(x.name)}</td>
    <td>${escapeHtml(x.quantity || "")}</td>
    <td>${escapeHtml(x.output || "")}</td>
  </tr>`;
}).join("") || '<tr><td colspan="4" class="empty">Belum ada catatan pada bulan ini.</td></tr>';

    const [year,month]=start.slice(0,7).split("-");
    const monthName=new Date(Number(year),Number(month)-1,1).toLocaleDateString("id-ID",{month:"long",year:"numeric"});
    $("reportIdentity").innerHTML=`Nama : ${escapeHtml(profile.full_name)}<br>NUPTK : ${escapeHtml(profile.nuptk||"-")}<br>Jabatan : ${escapeHtml(profile.job_title||"-")}<br>Unit Kerja : ${escapeHtml(profile.unit_work||"MTs. Ar-Rahmah")}<br>Bulan : ${escapeHtml(monthName)}`;
    $("signTeacher").textContent=profile.full_name||"";
    $("signAdmin").textContent="Gupronul Mubin, S.Ag., M.MPd.";
    $("signDate").innerHTML=`Tasikmalaya, ${new Date(Number(year),Number(month),0).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"})}<br>Guru<br><br><br><strong id="signTeacher">${escapeHtml(profile.full_name||"")}</strong>`;
  }
    async function createTeacher(event){
    event.preventDefault();

    const button = $("createTeacherBtn");
    const message = $("teacherMessage");

    const full_name = $("teacherName").value.trim();
    const email = $("teacherEmail").value.trim();
    const password = $("teacherPassword").value;
    const nuptk = $("teacherNuptk").value.trim();
    const job_title = $("teacherJobTitle").value.trim();
    const unit_work = $("teacherUnitWork").value.trim();

    message.textContent = "Sedang membuat akun guru...";
    button.disabled = true;

    try {
      const { data, error } = await supabaseClient.functions.invoke(
        "manage-teachers",
        {
          body: {
            full_name,
            email,
            password,
            nuptk,
            job_title,
            unit_work
          }
        }
      );

      if (error) {
        throw new Error(data?.error || error.message);
      }

      if (!data?.success) {
        throw new Error(data?.error || "Akun guru gagal dibuat.");
      }

      message.textContent = "Akun guru berhasil dibuat.";
      $("teacherForm").reset();
      $("teacherUnitWork").value = "MTs. Ar-Rahmah";

      await loadUsers();

    } catch (error) {
      message.textContent = "Gagal: " + error.message;
    } finally {
      button.disabled = false;
    }
  }
  async function approveTeacher(id, status){
  const action = status === "approved" ? "menyetujui" : "menolak";

  if (!confirm("Apakah Anda yakin ingin " + action + " pendaftaran guru ini?")) {
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("profiles")
      .update({
        approval_status: status,
        is_active: status === "approved"
      })
      .eq("id", id);

    if (error) throw error;

    alert(status === "approved"
      ? "Akun guru berhasil disetujui."
      : "Pendaftaran guru berhasil ditolak.");

    await loadUsers();

  } catch (error) {
    alert("Gagal memperbarui persetujuan: " + error.message);
  }
}

window.approveTeacher = approveTeacher;
async function loadUsers(){
  const {data,error}=await supabaseClient
    .from("profiles")
    .select("id,full_name,email,nuptk,job_title,unit_work,is_active,approval_status")
    .order("full_name");

  const rows = $("userRows");

  if(error){
    rows.innerHTML = `<tr><td colspan="6">${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  const search = ($("teacherSearch")?.value || "").trim().toLowerCase();
  const status = $("teacherStatusFilter")?.value || "all";

  const filtered = (data || []).filter(u => {
    const searchable = [
      u.full_name,
      u.email,
      u.nuptk,
      u.job_title,
      u.unit_work
    ].join(" ").toLowerCase();

    const matchSearch = searchable.includes(search);

    const matchStatus =
  status === "all" ||
  (status === "active" && u.approval_status === "approved" && u.is_active === true) ||
  (status === "inactive" && u.approval_status === "approved" && u.is_active === false) ||
  (status === "pending" && u.approval_status === "pending") ||
  (status === "rejected" && u.approval_status === "rejected");

    return matchSearch && matchStatus;
  });

  rows.innerHTML = filtered.map(u => `
  <tr>
    <td>${escapeHtml(u.full_name||"")}</td>
    <td>${escapeHtml(u.email||"")}</td>
    <td>${escapeHtml(u.nuptk||"-")}</td>
    <td>${escapeHtml(u.job_title||"-")}</td>
    <td>
      ${
        u.approval_status === "pending"
          ? "Menunggu Persetujuan"
          : u.approval_status === "rejected"
          ? "Ditolak"
          : u.is_active
          ? "Aktif"
          : "Nonaktif"
      }
    </td>
    <td>
      ${
        u.approval_status === "pending"
        ? `
          <button type="button" class="primary"
            onclick="approveTeacher('${u.id}','approved')">
            Setujui
          </button>
          <button type="button" class="secondary"
            onclick="approveTeacher('${u.id}','rejected')">
            Tolak
          </button>
        `
        : u.approval_status === "approved"
        ? `
          <button type="button" class="secondary"
            onclick="editTeacher('${u.id}')">
            Edit
          </button>
          <button type="button" class="secondary"
            onclick="toggleTeacherStatus('${u.id}',${u.is_active})">
            ${u.is_active?"Nonaktifkan":"Aktifkan"}
          </button>
          <button type="button" class="secondary"
            onclick="resetTeacherPassword('${u.id}')">
            Reset Password
          </button>
        `
        : "Tidak ada tindakan"
      }
    </td>
  </tr>
`).join("") || '<tr><td colspan="6" class="empty">Data guru tidak ditemukan.</td></tr>';
}

  async function editTeacher(id){
  const {data,error}=await supabaseClient
    .from("profiles")
    .select("id,full_name,nuptk,job_title,unit_work")
    .eq("id",id)
    .single();

  if(error){
    alert("Gagal mengambil data guru: "+error.message);
    return;
  }

  const full_name=prompt("Nama lengkap guru:",data.full_name||"");
  if(full_name===null) return;

  const nuptk=prompt("NUPTK:",data.nuptk||"");
  if(nuptk===null) return;

  const job_title=prompt("Jabatan:",data.job_title||"");
  if(job_title===null) return;

  const unit_work=prompt("Unit kerja:",data.unit_work||"MTs. Ar-Rahmah");
  if(unit_work===null) return;

  if(!full_name.trim()){
    alert("Nama lengkap tidak boleh kosong.");
    return;
  }

  const {error:updateError}=await supabaseClient
    .from("profiles")
    .update({
      full_name:full_name.trim(),
      nuptk:nuptk.trim()||null,
      job_title:job_title.trim()||null,
      unit_work:unit_work.trim()||"MTs. Ar-Rahmah"
    })
    .eq("id",id);

  if(updateError){
    alert("Gagal memperbarui data: "+updateError.message);
    return;
  }

    alert("Data guru berhasil diperbarui.");
  await loadUsers();
}

window.editTeacher = editTeacher;

async function toggleTeacherStatus(id, currentStatus){
  const action = currentStatus ? "menonaktifkan" : "mengaktifkan";

  if (!confirm("Apakah Anda yakin ingin " + action + " akun guru ini?")) {
    return;
  }

  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "manage-teachers",
      {
        body: {
          action: "toggle_status",
          id: id,
          is_active: !currentStatus
        }
      }
    );

    if (error) {
      throw new Error(data?.error || error.message);
    }

    if (!data?.success) {
      throw new Error(data?.error || "Status akun gagal diperbarui.");
    }

    alert("Status akun guru berhasil diperbarui.");
    await loadUsers();

  } catch (error) {
    alert("Gagal: " + error.message);
  }
}

window.toggleTeacherStatus = toggleTeacherStatus;
  async function resetTeacherPassword(id){
  const newPassword = prompt(
    "Masukkan kata sandi baru untuk guru (minimal 8 karakter):"
  );

  if (newPassword === null) return;

  if (newPassword.length < 8) {
    alert("Kata sandi minimal harus 8 karakter.");
    return;
  }

  const confirmation = confirm(
    "Apakah Anda yakin ingin mengganti kata sandi guru ini?"
  );

  if (!confirmation) return;

  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "manage-teachers",
      {
        body: {
          action: "reset_password",
          id: id,
          password: newPassword
        }
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    if (!data?.success) {
      throw new Error(data?.error || "Reset kata sandi gagal.");
    }

    alert("Kata sandi guru berhasil diperbarui.");

  } catch (error) {
    alert("Gagal: " + error.message);
  }
}

window.resetTeacherPassword = resetTeacherPassword;

async function showApp(user){
    currentUser=user;
    const {data,error}=await supabaseClient.from("profiles").select("*").eq("id",user.id).single();
    if(error) throw error;
    profile=data;
    if(profile.approval_status !== "approved") {
  throw new Error("Akun Anda belum disetujui administrator. Silakan menunggu persetujuan.");
}
if(profile.approval_status !== "approved") {
  throw new Error("Akun Anda belum disetujui administrator. Silakan menunggu persetujuan.");
}

if(!profile.is_active) {
  throw new Error("Akun ini sedang dinonaktifkan. Hubungi administrator.");
}
    loginView.classList.add("hidden"); appView.classList.remove("hidden");
    $("topName").textContent=profile.full_name; $("sideUser").textContent=profile.full_name+" · "+profile.email;
    $("welcomeName").textContent="Selamat datang, "+profile.full_name;
    $("rolePill").textContent=profile.role==="admin"?"Administrator":"Guru";
    document.querySelectorAll(".admin-only").forEach(x=>x.classList.toggle("hidden",profile.role!=="admin"));
    await loadMonthData(); setPage("dashboard");
  }
  $("showRegister").addEventListener("click",()=>{
  $("loginView").classList.add("hidden");
  $("registerView").classList.remove("hidden");
});

$("backToLogin").addEventListener("click",()=>{
  $("registerView").classList.add("hidden");
  $("loginView").classList.remove("hidden");
});
  
$("registerForm").addEventListener("submit", async e => {
  e.preventDefault();

  const name = $("registerName").value.trim();
  const email = $("registerEmail").value.trim();
  const nuptk = $("registerNuptk").value.trim();
  const jobTitle = $("registerJobTitle").value.trim();
  const unitWork = $("registerUnitWork").value.trim();
  const password = $("registerPassword").value;
  const passwordConfirm = $("registerPasswordConfirm").value;

  if (password.length < 8) {
    msg("registerMessage", "Kata sandi minimal 8 karakter.", true);
    return;
  }

  if (password !== passwordConfirm) {
    msg("registerMessage", "Konfirmasi kata sandi tidak sama.", true);
    return;
  }

  const button = $("registerSubmit");
  button.disabled = true;
  button.textContent = "Mengirim pendaftaran...";

  try {
    if (!supabaseClient) {
      throw new Error("Konfigurasi Supabase belum tersedia.");
    }

    const { data, error } = await supabaseClient.auth.signUp({
      email: email,
      password: password,
      options: {
        data: {
          full_name: name,
          nuptk: nuptk,
          job_title: jobTitle,
          unit_work: unitWork
        }
      }
    });

    if (error) throw error;

    if (data.session) {
      await supabaseClient.auth.signOut();
    }

    $("registerForm").reset();

    msg(
      "registerMessage",
      "Pendaftaran berhasil dikirim. Akun Anda menunggu persetujuan administrator."
    );

  } catch (error) {
    msg("registerMessage", "Pendaftaran gagal: " + error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Ajukan Pendaftaran";
  }
});

  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault(); msg("loginMessage","Memeriksa akun...");
    if(!supabaseClient){msg("loginMessage","Konfigurasi Supabase belum diisi pada config.js.",true);return;}
    const {data,error}=await supabaseClient.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
    if(error){msg("loginMessage",error.message,true);return;}
    try{await showApp(data.user);}catch(err){await supabaseClient.auth.signOut();msg("loginMessage",err.message,true);}
  });


async function exportReportWord(){
  try {
    const d = window.docx;

    if (!d) {
      alert("Pustaka Word belum berhasil dimuat. Periksa koneksi internet.");
      return;
    }

    const {
      Document, Packer, Paragraph, TextRun, ImageRun,
      Table, TableRow, TableCell,
      AlignmentType, WidthType, VerticalAlign, VerticalMergeType
    } = d;

    // Mengambil logo dan mengubahnya menjadi PNG
    const logoResponse = await fetch("logo-mts-ar-rahmah.webp.png");

    if (!logoResponse.ok) {
      throw new Error("File logo tidak ditemukan.");
    }

    const logoBlob = await logoResponse.blob();
    const logoUrl = URL.createObjectURL(logoBlob);
    const logoImage = new Image();

    logoImage.src = logoUrl;
    await logoImage.decode();

    const canvas = document.createElement("canvas");
    canvas.width = logoImage.naturalWidth;
    canvas.height = logoImage.naturalHeight;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(logoImage, 0, 0);

    const pngBlob = await new Promise(resolve =>
      canvas.toBlob(resolve, "image/png")
    );

    URL.revokeObjectURL(logoUrl);

    if (!pngBlob) {
      throw new Error("Logo gagal diproses.");
    }

    const logoData = new Uint8Array(
      await pngBlob.arrayBuffer()
    );

    const makeCell = (text, bold=false, center=false, width=2414) =>
  new TableCell({
    width: {size:width, type:WidthType.DXA},
    verticalAlign: VerticalAlign.CENTER,
    shading: bold ? {
      fill: "FFFF00",
      type: "clear"
    } : undefined,
    children: [
      new Paragraph({
        alignment: (bold || center)
          ? AlignmentType.CENTER
          : AlignmentType.LEFT,
        children: [
          new TextRun({
            text:String(text || ""),
            bold
          })
        ]
      })
    ]
  });

    
const headers = ["Tanggal","Kegiatan Harian","Kuantitas","Out Put"];

const tableRows = [
  new TableRow({
    children: [
  makeCell(headers[0],true,true,2414),
  makeCell(headers[1],true,true,4111),
  makeCell(headers[2],true,true,1418),
  makeCell(headers[3],true,true,1695)
]
  })
];

let pendingDateMerge = 0;

$("reportRows").querySelectorAll("tr").forEach(tr => {
  const cells = [...tr.querySelectorAll("td")];

  if (cells.length === 4) {
    const span = Number(cells[0].rowSpan || 1);

    tableRows.push(
      new TableRow({
        children: [
          new TableCell({
            width: {size:2414,type:WidthType.DXA},
            verticalAlign: VerticalAlign.CENTER,
            ...(span > 1 ? {
              verticalMerge: VerticalMergeType.RESTART
            } : {}),
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({text:cells[0].innerText})
                ]
              })
            ]
          }),
          makeCell(cells[1].innerText, false, false, 4112),
makeCell(cells[2].innerText, false, true, 1418),
makeCell(cells[3].innerText, false, true, 1695)
        ]
      })
    );

    pendingDateMerge = span - 1;

  } else if (cells.length === 3 && pendingDateMerge > 0) {
    tableRows.push(
      new TableRow({
        children: [
          new TableCell({
            width: {size:2414,type:WidthType.DXA},
            verticalAlign: VerticalAlign.CENTER,
            verticalMerge: VerticalMergeType.CONTINUE,
            children: [new Paragraph({text:""})]
          }),
          makeCell(cells[0].innerText, false, false, 4112),
makeCell(cells[1].innerText, false, true, 1418),
makeCell(cells[2].innerText, false, true, 1695)
        ]
      })
    );

    pendingDateMerge--;
  }
});


    const identity = $("reportIdentity").innerText
      .split("\n")
      .filter(x => x.trim());

    const identityParagraphs = identity.map(line =>
      new Paragraph({
        children: [new TextRun({text:line,size:22})]
      })
    );

    const adminLines = [
      "Mengetahui,",
      "Kepala Madrasah",
      "",
      "",
      $("signAdmin").innerText,
      "NUPTK: 8460753655200002"
    ];

    const teacherLines = $("signDate").innerText
      .split("\n");

    const signatureCell = lines =>
      new TableCell({
        width: {size:50,type:WidthType.PERCENTAGE},
        children: lines.map(line =>
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text:line,
                bold:line === $("signAdmin").innerText ||
                     line === $("signTeacher").innerText
              })
            ]
          })
        )
      });

    // Kop surat: logo kiri, tulisan tepat di tengah kertas
    const letterhead = new Table({
      width: {size:100,type:WidthType.PERCENTAGE},
      columnWidths: [1500,7000,1500],
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: {size:15,type:WidthType.PERCENTAGE},
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new ImageRun({
                      data: logoData,
                      transformation: {
                        width:85,
                        height:98
                      }
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              width: {size:70,type:WidthType.PERCENTAGE},
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text:"YAYASAN AR-ROHMAH RAHAYU SATU",
                      bold:true,size:26
                    })
                  ]
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text:"MADRASAH TSANAWIYAH AR-RAHMAH",
                      bold:true,size:30
                    })
                  ]
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text:'Status: Terakreditasi "A" | NSM. 121232780032 | NPSN. 69895106',
                      size:20
                    })
                  ]
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text:"Kampus: Rahayu I RT. 02 RW. 02 Kel. Sukahurip Kec. Tamansari Kota Tasikmalaya",
                      size:20
                    })
                  ]
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text:"Telp. 085 223 684 055 | Email: arrahrahmts2@gmail.com",
                      size:20
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              width: {size:15,type:WidthType.PERCENTAGE},
              children: [new Paragraph({text:" "})]
            })
          ]
        })
      ]
    });

    const report = new Document({
  sections: [{
    properties: {
      page: {
        margin: {
          top: 850,
          right: 1134,
          bottom: 1134,
          left: 1134
        }
      }
    },
    children: [
          letterhead,
          new Paragraph({
            border: {
              bottom: {
                color:"000000",
                size:12,
                style:"double"
              }
            },
            children:[new TextRun(" ")]
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing:{before:200,after:200},
            children: [
              new TextRun({
                text:"LAPORAN CAPAIAN KINERJA HARIAN GURU",
                bold:true,size:26
              })
            ]
          }),
          ...identityParagraphs,
          new Paragraph({text:" "}),
new Table({
  width:{size:100,type:WidthType.PERCENTAGE},
  columnWidths:[2414,4112,1417,1695],
  rows:tableRows
}),
          new Paragraph({text:" "}),
          new Table({
            width:{size:100,type:WidthType.PERCENTAGE},
            rows:[
              new TableRow({
                children:[
                  signatureCell(adminLines),
                  signatureCell(teacherLines)
                ]
              })
            ]
          })
        ]
      }]
    });

    const blob = await Packer.toBlob(report);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = "LCKH_" +
      ($("reportMonth").value || "Laporan") + ".docx";

    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url),1000);

  } catch(error) {
    console.error(error);
    alert("Gagal membuat dokumen Word: " + error.message);
  }
}

  
$("teacherForm").addEventListener("submit",createTeacher);
  $("teacherSearch").addEventListener("input",loadUsers);
$("teacherStatusFilter").addEventListener("change",loadUsers);
  $("logoutBtn").addEventListener("click",async()=>{await supabaseClient.auth.signOut();location.reload();});
  document.querySelectorAll(".nav-link").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.page)));
  document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.goto)));
  $("activityForm").addEventListener("submit",async e=>{
    e.preventDefault(); msg("activityMessage","Menyimpan...");
    const payload={user_id:currentUser.id,activity_date:$("activityDate").value,activity_name:$("activityName").value.trim(),quantity:$("quantity").value.trim(),output:$("output").value,notes:$("notes").value.trim()||null};
    const {error}=await supabaseClient.from("activities").insert(payload);
    if(error){msg("activityMessage",error.message,true);return;}
    $("activityName").value="";$("notes").value="";msg("activityMessage","Kegiatan berhasil disimpan.");
    await loadMonthData();
  });
  async function addAttendance(type){
    msg("attendanceMessage","Menyimpan absensi...");
    const {error}=await supabaseClient.from("attendance").insert({user_id:currentUser.id,attendance_date:today,attendance_type:type,attendance_method:"manual",output:"Disiplin"});
    if(error){msg("attendanceMessage",error.code==="23505"?"Absensi jenis ini sudah tercatat hari ini.":error.message,true);return;}
    msg("attendanceMessage",type==="masuk"?"Absensi masuk berhasil dicatat.":"Absensi pulang berhasil dicatat.");
    await loadMonthData();
  }
  $("checkInBtn").addEventListener("click",()=>addAttendance("masuk"));
  $("checkOutBtn").addEventListener("click",()=>addAttendance("pulang"));
  $("refreshReport").addEventListener("click",loadReport);
  $("printBtn").addEventListener("click",()=>window.print());
  $("exportWordBtn").addEventListener("click",exportReportWord);
$("reportMonth").addEventListener("change",loadReport);

  if(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_URL.includes("PASTE_")){
    supabaseClient=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
    supabaseClient.auth.getSession().then(async({data})=>{if(data.session){try{await showApp(data.session.user)}catch(e){console.error(e)}}});
  }
})();
