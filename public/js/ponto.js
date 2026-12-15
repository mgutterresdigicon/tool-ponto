import { savePeriodo, loadPeriodoData, listenPeriodo, saveSettings, loadSettings, savePeriodoConfig, loadPeriodoConfigs, saveNotificationSettings, getCargaHerdada, saveCargaLocal, getCargaLocal } from "./storage.js";
import { checkNotifications, requestNotificationPermission } from "./notifications.js";
import { modal } from "./modal.js";

const tbody = document.getElementById('tbody');

// ─── Utilidades ───
export function timeToMin(str) {
  if (!str || str.trim() === '') return null;
  const [h, m] = str.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

export function minToStr(min) {
  if (min == null) return '';
  const neg = min < 0;
  min = Math.abs(min);
  return (neg ? '-' : '') + String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
}

function formatInput(inp) {
  const v = inp.value.replace(/[^0-9]/g, '');
  if (!v) return;
  if (inp.value.includes(':')) return;
  if (v.length <= 2) inp.value = v.padStart(2, '0') + ':00';
  else { const p = v.padStart(4, '0'); inp.value = p.slice(0, 2) + ':' + p.slice(2, 4); }
}

// ─── Turno 3 ───
function updateT3Visibility() {
  const hasT3 = tbody.querySelector('.turno3') != null;
  document.querySelectorAll('.col-t3').forEach(el => el.style.display = hasT3 ? 'table-cell' : 'none');
  tbody.querySelectorAll('tr').forEach(tr => {
    const has = tr.querySelector('.turno3');
    let placeholders = tr.querySelectorAll('.t3-placeholder');
    if (hasT3 && !has && placeholders.length === 0) {
      const inp = tr.querySelectorAll('input[type="text"]');
      const s2td = inp[7].parentElement;
      const t2td = s2td.nextElementSibling;
      for (let i = 0; i < 3; i++) { const td = document.createElement('td'); td.className = 't3-placeholder'; t2td.after(td); }
    } else if (!hasT3 && placeholders.length) {
      placeholders.forEach(el => el.remove());
    }
  });
}

window.addTurno3 = function(tr) {
  if (tr.querySelector('.turno3')) {
    tr.querySelectorAll('.turno3').forEach(el => el.remove());
    calcRow(tr);
    return;
  }
  tr.querySelectorAll('.t3-placeholder').forEach(el => el.remove());
  const inp = tr.querySelectorAll('input[type="text"]');
  const s2td = inp[7].parentElement;
  const t2td = s2td.nextElementSibling;
  const e3td = document.createElement('td');
  e3td.className = 'turno3';
  e3td.innerHTML = '<input type="text" style="width:55px">';
  const s3td = document.createElement('td');
  s3td.className = 'turno3';
  s3td.innerHTML = '<input type="text" style="width:55px">';
  const t3td = document.createElement('td');
  t3td.className = 'turno3 calc';
  t2td.after(e3td, s3td, t3td);
  [e3td, s3td].forEach((td, i) => {
    const input = td.querySelector('input');
    input.addEventListener('input', () => calcRow(tr));
    input.addEventListener('blur', function() { formatInput(this); calcRow(tr); });
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        formatInput(this);
        calcRow(tr);
        if (i === 0) { s3td.querySelector('input').focus(); }
        else { const next = tr.nextElementSibling?.querySelectorAll('input[type="text"]')[4]; if (next) { next.focus(); next.select(); } }
      }
    });
  });
  calcRow(tr);
};

// ─── Cálculos ───
function calcRow(tr) {
  const inp = tr.querySelectorAll('input[type="text"]');
  const baseCarga = timeToMin(document.getElementById('cargaDia').value) || 528;
  const bonus = timeToMin(inp[1].value) || 0;
  const comp = timeToMin(inp[3].value) || 0;
  const carga = Math.abs(baseCarga - bonus + comp);
  inp[2].value = minToStr(carga);

  const diaNum = parseInt(inp[0].value);
  const semCell = tr.querySelector('.dia-sem');
  if (diaNum && semCell) {
    const dias = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
    const sel = document.getElementById('selPeriodo').value;
    const m1 = parseInt(sel) - 1;
    const year = parseInt(document.getElementById('anoCtrl').value);
    const cfg = JSON.parse(localStorage.getItem('ponto_periodo_' + sel) || 'null');
    const diaIni = cfg ? cfg.ini : 16;
    const mes = diaNum >= diaIni ? m1 : (m1 + 1) % 12;
    const y = (diaNum < diaIni && m1 === 11) ? year + 1 : year;
    semCell.textContent = dias[new Date(y, mes, diaNum).getDay()];
  } else if (semCell) { semCell.textContent = ''; }

  const e1 = timeToMin(inp[4].value), s1 = timeToMin(inp[5].value);
  const e2 = timeToMin(inp[6].value), s2 = timeToMin(inp[7].value);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const s1Calc = s1 != null ? s1 : (e1 != null ? nowMin : null);
  const s2Calc = s2 != null ? s2 : (e2 != null ? nowMin : null);
  const t1 = (e1 != null && s1Calc != null) ? s1Calc - e1 : null;
  const t2 = (e2 != null && s2Calc != null) ? s2Calc - e2 : null;

  const t3inputs = tr.querySelectorAll('.turno3 input');
  const e3 = t3inputs.length ? timeToMin(t3inputs[0].value) : null;
  const s3 = t3inputs.length ? timeToMin(t3inputs[1].value) : null;
  const s3Calc = s3 != null ? s3 : (e3 != null ? nowMin : null);
  const t3 = (e3 != null && s3Calc != null) ? s3Calc - e3 : null;

  const total = (t1 != null || t2 != null || t3 != null) ? (t1 || 0) + (t2 || 0) + (t3 || 0) : null;

  let normal = null, extra = null, he = null;
  if (e1 != null) {
    const intervalo = (e2 != null && s1 != null) ? e2 - s1 : 60;
    const intervalo2 = (e3 != null && s2 != null) ? e3 - s2 : 0;
    normal = e1 + carga + intervalo + intervalo2;
    extra = e1 + 600 + intervalo + intervalo2;
  }
  if (total != null) { const diff = total - carga; he = Math.abs(diff) >= 6 ? diff : 0; }

  const c = tr.querySelectorAll('.calc:not(.turno3)');
  c[0].textContent = minToStr(t1);
  c[1].textContent = minToStr(t2);
  const t3cell = tr.querySelector('.turno3.calc');
  if (t3cell) t3cell.textContent = minToStr(t3);
  c[2].textContent = minToStr(normal);
  c[2].style.color = '#ff9800';
  c[3].textContent = minToStr(extra);
  c[3].style.color = '#e74c3c';
  c[4].textContent = total != null ? (total / 60).toFixed(2) : '';
  c[5].textContent = minToStr(total);
  c[6].textContent = minToStr(he);
  c[6].className = 'calc ' + (he != null ? (he >= 0 ? 'positive' : 'negative') : '');

  updateSummary();
}

// ─── Linhas ───
window.addRow = function(dia = '', bonus = '', carga = '', comp = '', e1 = '', s1 = '', e2 = '', s2 = '', before = null) {
  if (!carga) carga = document.getElementById('cargaDia').value;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><button class="row-btn" onclick="addRow('','','','','','','','',this.closest('tr').nextElementSibling)" title="Adicionar linha abaixo">+</button><button class="row-btn btn-del" onclick="removerLinha(this.closest('tr'))" title="Remover linha">✕</button><button class="row-btn" onclick="addTurno3(this.closest('tr'))" title="Adicionar/remover turno 3">³</button></td>
    <td><input type="text" value="${dia}" placeholder="DD" style="width:35px"></td>
    <td class="dia-sem"></td>
    <td class="col-bc"><input type="text" value="${bonus}" style="width:45px"></td>
    <td><input type="text" value="${carga}" style="width:55px" readonly tabindex="-1" class="calc-input"></td>
    <td class="col-bc"><input type="text" value="${comp}" style="width:45px"></td>
    <td><input type="text" value="${e1}"></td>
    <td><input type="text" value="${s1}"></td>
    <td class="calc"></td>
    <td><input type="text" value="${e2}"></td>
    <td><input type="text" value="${s2}"></td>
    <td class="calc"></td>
    <td class="calc"></td>
    <td class="calc"></td>
    <td class="calc"></td>
    <td class="calc"></td>
    <td class="calc"></td>
    <td class="calc he-acum"></td>
  `;
  const inputs = tr.querySelectorAll('input[type="text"]');
  inputs.forEach((inp, idx) => {
    inp.addEventListener('input', () => calcRow(tr));
    inp.addEventListener('blur', function() { if (idx >= 1 && idx !== 2) { formatInput(this); calcRow(tr); } });
    inp.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (idx >= 1 && idx !== 2) { formatInput(this); calcRow(tr); }
        let next;
        if (idx === 7) {
          const e3 = tr.querySelector('.turno3 input');
          next = e3 || tr.nextElementSibling?.querySelectorAll('input[type="text"]')[4];
        }
        else if (idx < 4) next = inputs[4];
        else next = inputs[idx + 1];
        if (next) { next.focus(); next.select(); }
      }
    });
  });
  if (before) tbody.insertBefore(tr, before);
  else tbody.appendChild(tr);
  calcRow(tr);
  return tr;
};

// ─── Summary ───
window.updateSummary = function() {
  updateT3Visibility();
  let sumCarga = 0, sumCargaParcial = 0, sumTrab = 0, sumHE = 0, sumAzure = 0;
  const baseCarga = timeToMin(document.getElementById('cargaDia').value) || 528;
  tbody.querySelectorAll('tr').forEach(tr => {
    const inp = tr.querySelectorAll('input[type="text"]');
    const bonus = timeToMin(inp[1].value) || 0;
    const comp = timeToMin(inp[3].value) || 0;
    const carga = Math.abs(baseCarga - bonus + comp);
    const e1 = timeToMin(inp[4].value), s1 = timeToMin(inp[5].value);
    const e2 = timeToMin(inp[6].value), s2 = timeToMin(inp[7].value);
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const s1Calc = s1 != null ? s1 : (e1 != null ? nowMin : null);
    const s2Calc = s2 != null ? s2 : (e2 != null ? nowMin : null);
    const t1 = (e1 != null && s1Calc != null) ? s1Calc - e1 : 0;
    const t2 = (e2 != null && s2Calc != null) ? s2Calc - e2 : 0;
    const t3inputs = tr.querySelectorAll('.turno3 input');
    const e3 = t3inputs.length ? timeToMin(t3inputs[0].value) : null;
    const s3 = t3inputs.length ? timeToMin(t3inputs[1].value) : null;
    const s3Calc = s3 != null ? s3 : (e3 != null ? nowMin : null);
    const t3 = (e3 != null && s3Calc != null) ? s3Calc - e3 : 0;
    const total = t1 + t2 + t3;
    sumCarga += carga;
    if (e1 != null) {
      sumCargaParcial += carga;
      sumTrab += total;
      const diff = total - carga;
      sumHE += Math.abs(diff) >= 6 ? diff : 0;
      sumAzure += total / 60;
    }
    const heAcumCell = tr.querySelector('.he-acum');
    if (heAcumCell) {
      heAcumCell.textContent = minToStr(sumHE);
      heAcumCell.className = 'calc he-acum ' + (sumHE >= 0 ? 'positive' : 'negative');
    }
  });
  document.getElementById('sumCarga').textContent = minToStr(sumCarga);
  document.getElementById('sumCargaParcial').textContent = minToStr(sumCargaParcial);
  document.getElementById('sumTrab').textContent = minToStr(sumTrab);
  document.getElementById('sumHE').textContent = minToStr(sumHE);
  document.getElementById('sumHE').className = sumHE >= 0 ? 'positive' : 'negative';
  document.getElementById('sumAzure').textContent = sumAzure.toFixed(2);
};

// ─── Toggle Dias ───
let _showAllDays = false;
window.toggleDias = function() {
  _showAllDays = !_showAllDays;
  applyDaysFilter();
  const btn = document.getElementById('btn-toggle-dias');
  if (btn) btn.classList.toggle('active', _showAllDays);
};

// ─── Remover Linha ───
window.removerLinha = async function(tr) {
  const inputs = tr.querySelectorAll('input[type="text"]');
  const hasData = Array.from(inputs).slice(3).some(i => i.value.trim() !== '');
  if (hasData) {
    const ok = await modal('⚠ Confirmação', 'Deseja remover o dia ' + inputs[0].value + '?', {confirm: true});
    if (!ok) return;
  }
  tr.remove();
  updateSummary();
};

// ─── Registrar Ponto ───
let _registrarCooldownUntil = 0;
window.registrarPonto = async function() {
  const btn = document.getElementById('btn-registrar');

  // Cooldown: bloqueia por 60s após o último registro para evitar duplicatas no mesmo minuto
  if (Date.now() < _registrarCooldownUntil) return;

  // Animação de press
  if (btn) {
    btn.classList.add('registering');
    btn.disabled = true;
    btn.addEventListener('animationend', () => btn.classList.remove('registering'), { once: true });
  }

  const now = new Date();
  const dia = String(now.getDate());
  const hora = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

  // Encontrar a linha do dia atual
  let tr = null;
  tbody.querySelectorAll('tr').forEach(row => {
    const inp = row.querySelectorAll('input[type="text"]');
    if (inp[0].value === dia) tr = row;
  });

  if (!tr) {
    if (btn) btn.disabled = false;
    modal('⚠ Aviso', 'Dia ' + dia + ' não encontrado na tabela.');
    return;
  }

  const inp = tr.querySelectorAll('input[type="text"]');
  // Campos: 0=Dia, 1=Bônus, 2=Carga, 3=Comp, 4=E1, 5=S1, 6=E2, 7=S2
  let campo = null;
  if (!inp[4].value) campo = inp[4];       // Entrada1
  else if (!inp[5].value) campo = inp[5];  // Saída1
  else if (!inp[6].value) campo = inp[6];  // Entrada2
  else if (!inp[7].value) campo = inp[7];  // Saída2
  else {
    // Verificar turno 3
    const t3inputs = tr.querySelectorAll('.turno3 input');
    if (t3inputs.length) {
      if (!t3inputs[0].value) campo = t3inputs[0];
      else if (!t3inputs[1].value) campo = t3inputs[1];
    }
  }

  if (!campo) {
    if (btn) btn.disabled = false;
    modal('⚠ Aviso', 'Todos os campos do dia ' + dia + ' já estão preenchidos.');
    return;
  }

  try {
    campo.value = hora;
    campo.dispatchEvent(new Event('input'));

    // Salvar automaticamente e verificar notificações
    await salvar();
    checkNotifications();

    // Ativar cooldown de 60s e atualizar visual do botão
    _registrarCooldownUntil = Date.now() + 60_000;
    if (btn) {
      btn.classList.add('cooldown');
      const remaining = document.createElement('span');
      remaining.id = 'btn-registrar-countdown';
      remaining.style.cssText = 'font-size:11px;opacity:.8;margin-left:4px';
      btn.appendChild(remaining);
      let secs = 60;
      const tick = setInterval(() => {
        secs--;
        if (remaining.isConnected) remaining.textContent = `(${secs}s)`;
        if (secs <= 0) {
          clearInterval(tick);
          btn.classList.remove('cooldown');
          remaining.remove();
        }
      }, 1000);
    }
  } finally {
    if (btn) btn.disabled = false;
  }
};

// ─── Salvar / Carregar ───
window.salvar = async function() {
  const ano = document.getElementById('anoCtrl').value;
  const periodo = document.getElementById('selPeriodo').value;
  // Salvar período atual da tela
  const data = [];
  tbody.querySelectorAll('tr').forEach(tr => {
    const vals = Array.from(tr.querySelectorAll('input[type="text"]')).map(i => i.value);
    const t3inputs = tr.querySelectorAll('.turno3 input');
    const row = vals.slice(0, 8);
    if (t3inputs.length) { row.push(t3inputs[0].value); row.push(t3inputs[1].value); }
    data.push(row);
  });
  localStorage.setItem(`ponto${ano}_${periodo}`, JSON.stringify(data));
  // A carga da tela pertence ao período selecionado
  const cargaAtual = document.getElementById('cargaDia').value;
  saveCargaLocal(ano, periodo, cargaAtual);
  // Salvar todos os períodos de todos os anos no Firestore
  try {
    window._saving = true;
    const chaves = [];
    for (let i = 0; i < localStorage.length; i++) chaves.push(localStorage.key(i));
    for (const k of chaves) {
      const match = k.match(/^ponto(\d{4})_(\d{2})$/);
      if (match) {
        const rows = JSON.parse(localStorage.getItem(k));
        // Outros períodos mantêm a carga que já tinham (undefined = preserva no Firestore)
        await savePeriodo(match[1], match[2], rows, getCargaLocal(match[1], match[2]) || undefined);
      }
    }
    window._saving = false;
    modal('✔ Salvo', 'Todos os dados salvos com sucesso!');
  } catch(e) {
    window._saving = false;
    modal('⚠ Erro', 'Erro ao salvar: ' + e.message);
  }
};

export async function loadPeriodo() {
  const sel = document.getElementById('selPeriodo').value;
  const ano = document.getElementById('anoCtrl').value;
  tbody.innerHTML = '';
  const saved = await loadPeriodoData(ano, sel);
  // Carga do período: a salva nele, ou herdada do período anterior
  const cargaInput = document.getElementById('cargaDia');
  cargaInput.value = (saved && saved.cargaDia) || await getCargaHerdada(ano, sel);
  const data = saved && saved.rows;
  if (data) {
    renderRows(data);
  } else {
    const cfg = JSON.parse(localStorage.getItem('ponto_periodo_' + sel) || 'null');
    const diaIni = cfg ? cfg.ini : 16;
    const diaFim = cfg ? cfg.fim : 15;
    const m1 = parseInt(sel) - 1, year = parseInt(ano);
    const today = new Date();
    today.setHours(0,0,0,0);
    for (let d = diaIni; d <= new Date(year, m1 + 1, 0).getDate(); d++) {
      const dt = new Date(year, m1, d);
      if (dt > today) break;
      if (dt.getDay() % 6 !== 0) addRow(String(d));
    }
    const m2 = (m1 + 1) % 12, y2 = m1 === 11 ? year + 1 : year;
    for (let d = 1; d <= diaFim; d++) {
      const dt = new Date(y2, m2, d);
      if (dt > today) break;
      if (dt.getDay() % 6 !== 0) addRow(String(d));
    }
  }
  // Escutar mudanças em tempo real
  listenPeriodo(ano, sel, (newData, newCarga) => {
    if (!window._saving) {
      tbody.innerHTML = '';
      if (newCarga) document.getElementById('cargaDia').value = newCarga;
      renderRows(newData);
      ensureToday();
      applyDaysFilter();
    }
  });
  ensureToday();
  applyDaysFilter();
}

function ensureToday() {
  const now = new Date();
  if (now.getDay() % 6 !== 0) {
    const today = String(now.getDate());
    const sel = document.getElementById('selPeriodo').value;
    const ano = parseInt(document.getElementById('anoCtrl').value);
    const cfg = JSON.parse(localStorage.getItem('ponto_periodo_' + sel) || 'null');
    const diaIni = cfg ? cfg.ini : 16;
    const diaFim = cfg ? cfg.fim : 15;
    const m1 = parseInt(sel) - 1;
    const m2 = (m1 + 1) % 12;
    const y2 = m1 === 11 ? ano + 1 : ano;
    const todayNum = now.getDate();
    const todayMes = now.getMonth();
    const todayAno = now.getFullYear();
    // Verificar se hoje está dentro do intervalo do período
    const iniDt = new Date(ano, m1, diaIni);
    const fimDt = new Date(y2, m2, diaFim);
    const todayDt = new Date(todayAno, todayMes, todayNum);
    if (todayDt < iniDt || todayDt > fimDt) return; // hoje não pertence a este período
    const exists = Array.from(tbody.querySelectorAll('tr')).some(tr => tr.querySelectorAll('input[type="text"]')[0].value === today);
    if (!exists) addRow(today);
  }
}

function applyDaysFilter() {
  const today = String(new Date().getDate());
  tbody.querySelectorAll('tr').forEach(tr => {
    const dia = tr.querySelectorAll('input[type="text"]')[0].value;
    if (dia === today) { tr.style.display = ''; return; }
    tr.style.display = _showAllDays ? '' : 'none';
  });
}

function renderRows(data) {
  const today = new Date();
  today.setHours(0,0,0,0);
  const sel = document.getElementById('selPeriodo').value;
  const ano = parseInt(document.getElementById('anoCtrl').value);
  const cfg = JSON.parse(localStorage.getItem('ponto_periodo_' + sel) || 'null');
  const diaIni = cfg ? cfg.ini : 16;
  const diaFim = cfg ? cfg.fim : 15;
  const m1 = parseInt(sel) - 1;
  const m2 = (m1 + 1) % 12;
  const y2 = m1 === 11 ? ano + 1 : ano;

  data.forEach(v => {
    // Verificar se é dia futuro sem dados
    const diaNum = parseInt(v[0]);
    if (diaNum) {
      const mes = diaNum >= diaIni ? m1 : m2;
      const y = (diaNum < diaIni && m1 === 11) ? ano + 1 : ano;
      const dt = new Date(y, mes, diaNum);
      const hasData = v.slice(1).some(val => val && val !== '08:48');
      if (dt > today && !hasData) return; // pular dia futuro vazio
      // Pular dias fora do intervalo do período (pertencem ao próximo período)
      const fimDt = new Date(y2, m2, diaFim);
      if (dt > fimDt) return;
    }
    const tr = addRow(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7]);
    if (v[8] || v[9]) {
      addTurno3(tr);
      const t3inputs = tr.querySelectorAll('.turno3 input');
      if (t3inputs[0]) t3inputs[0].value = v[8] || '';
      if (t3inputs[1]) t3inputs[1].value = v[9] || '';
      calcRow(tr);
    }
  });
}

// ─── Exportar ───
window.exportCSV = function() {
  let csv = 'Dia;Bonus;Carga;Comp;Entrada1;Saida1;Total1;Entrada2;Saida2;Total2;Normal;Extra;Total;Azure;HoraExtra\n';
  tbody.querySelectorAll('tr').forEach(tr => {
    const cells = Array.from(tr.querySelectorAll('td')).slice(1);
    csv += cells.map(c => { const i = c.querySelector('input'); return i ? i.value : c.textContent; }).join(';') + '\n';
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `ponto_${document.getElementById('selPeriodo').value}_${document.getElementById('anoCtrl').value}.csv`;
  a.click();
};

window.exportJSON = function() {
  const ano = document.getElementById('anoCtrl').value;
  const key = `ponto${ano}_`;
  const allData = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(key)) allData[k] = JSON.parse(localStorage.getItem(k));
    // Carga/dia de cada período (ex.: "pontoCarga2026_05": "08:48")
    if (k.startsWith(`pontoCarga${ano}_`)) allData[k] = localStorage.getItem(k);
  }
  const periodo = document.getElementById('selPeriodo').value;
  allData[`pontoCarga${ano}_${periodo}`] = document.getElementById('cargaDia').value;
  const cur = [];
  tbody.querySelectorAll('tr').forEach(tr => {
    const vals = Array.from(tr.querySelectorAll('input[type="text"]')).map(i => i.value).slice(0, 8);
    const t3inputs = tr.querySelectorAll('.turno3 input');
    if (t3inputs.length) { vals.push(t3inputs[0].value); vals.push(t3inputs[1].value); }
    cur.push(vals);
  });
  allData[key + periodo] = cur;
  const sorted = Object.keys(allData).sort().reduce((o, k) => { o[k] = allData[k]; return o; }, {});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(sorted, null, 2)], { type: 'application/json' }));
  a.download = `ponto_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};

window.importJSON = function(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const data = JSON.parse(e.target.result);
    let periodos = 0;
    for (const [k, v] of Object.entries(data)) {
      if (/^ponto\d{4}_\d{2}$/.test(k) && Array.isArray(v)) {
        localStorage.setItem(k, JSON.stringify(v));
        periodos++;
      } else if (/^pontoCarga\d{4}_\d{2}$/.test(k) && /^\d{2}:\d{2}$/.test(v)) {
        // Backups antigos não têm carga; quando têm, ela é guardada como texto puro
        localStorage.setItem(k, v);
      }
    }
    modal('✔ Importado', periodos + ' período(s) restaurados.');
    loadPeriodo();
  };
  reader.readAsText(file);
  event.target.value = '';
};

// ─── Controles ───
window.toggleBonusComp = function() {
  const cols = document.querySelectorAll('.col-bc');
  const isShowing = cols[0]?.style.display === 'table-cell';
  cols.forEach(el => { el.style.display = isShowing ? '' : 'table-cell'; });
  const btn = document.getElementById('btn-bonus-comp');
  if (btn) btn.classList.toggle('active', !isShowing);
};

window.toggleExport = function() {
  const group = document.querySelector('.group-export');
  const isShowing = group.classList.contains('show');
  group.classList.toggle('show', !isShowing);
  const btn = document.getElementById('btn-toggle-export');
  if (btn) btn.classList.toggle('active', !isShowing);
};

window.editarPeriodo = async function() {
  const sel = document.getElementById('selPeriodo');
  const opt = sel.options[sel.selectedIndex];
  const cfg = JSON.parse(localStorage.getItem('ponto_periodo_' + sel.value) || 'null');
  const diaIni = cfg ? cfg.ini : 16;
  const diaFim = cfg ? cfg.fim : 15;
  const ano = document.getElementById('anoCtrl').value;
  const mesIni = parseInt(sel.value);
  const mesFim = mesIni % 12 + 1;

  const bg = document.getElementById('modalBg');
  const modalEl = document.querySelector('.modal');
  document.getElementById('modalTitle').textContent = '✏️ Editar Período';
  document.getElementById('modalMsg').textContent = '';
  document.getElementById('modalInput').style.display = 'none';
  document.getElementById('modalCancel').style.display = '';

  // Inserir campos de data
  const iniVal = `${ano}-${String(mesIni).padStart(2,'0')}-${String(diaIni).padStart(2,'0')}`;
  const fimVal = `${mesFim < mesIni ? parseInt(ano)+1 : ano}-${String(mesFim).padStart(2,'0')}-${String(diaFim).padStart(2,'0')}`;
  let container = document.getElementById('modal-periodo-fields');
  if (!container) {
    container = document.createElement('div');
    container.id = 'modal-periodo-fields';
    container.style.cssText = 'display:flex;gap:12px;margin:12px 0;align-items:center';
    container.innerHTML = `<label style="font-size:13px">Início:</label><input type="date" id="mpInicio" style="padding:6px;background:#1a1a2e;color:#e0e0e0;border:1px solid #444;border-radius:4px">
      <label style="font-size:13px">Fim:</label><input type="date" id="mpFim" style="padding:6px;background:#1a1a2e;color:#e0e0e0;border:1px solid #444;border-radius:4px">`;
    document.getElementById('modalMsg').after(container);
  }
  container.style.display = 'flex';
  document.getElementById('mpInicio').value = iniVal;
  document.getElementById('mpFim').value = fimVal;
  bg.classList.add('active');

  const result = await new Promise(resolve => {
    document.getElementById('modalOk').onclick = () => resolve(true);
    document.getElementById('modalCancel').onclick = () => resolve(null);
  });
  bg.classList.remove('active');
  container.style.display = 'none';

  if (!result) return;
  const iniStr = document.getElementById('mpInicio').value;
  const fimStr = document.getElementById('mpFim').value;
  const [, iniMes, newIni] = iniStr.split('-').map(Number);
  const [, fimMes, newFim] = fimStr.split('-').map(Number);
  const label = `${String(newIni).padStart(2,'0')}/${String(iniMes).padStart(2,'0')} - ${String(newFim).padStart(2,'0')}/${String(fimMes).padStart(2,'0')}`;
  opt.textContent = label;
  await savePeriodoConfig(sel.value, { label, ini: newIni, fim: newFim });

  // Ajustar período anterior
  const idxAtual = sel.selectedIndex;
  if (idxAtual > 0) {
    const prevOpt = sel.options[idxAtual - 1];
    const prevCfg = JSON.parse(localStorage.getItem('ponto_periodo_' + prevOpt.value) || 'null');
    const prevIni = prevCfg ? prevCfg.ini : 16;
    const prevFim = newIni - 1;
    const prevLabel = String(prevIni).padStart(2,'0') + '/' + prevOpt.value + ' - ' + String(prevFim).padStart(2,'0') + '/' + sel.value;
    prevOpt.textContent = prevLabel;
    await savePeriodoConfig(prevOpt.value, { label: prevLabel, ini: prevIni, fim: prevFim });
  }
  // Ajustar próximo período
  if (idxAtual < sel.options.length - 1) {
    const nextOpt = sel.options[idxAtual + 1];
    const nextCfg = JSON.parse(localStorage.getItem('ponto_periodo_' + nextOpt.value) || 'null');
    const nextFim = nextCfg ? nextCfg.fim : 15;
    const nextIni = newFim + 1;
    const nextLabel = String(nextIni).padStart(2,'0') + '/' + nextOpt.value + ' - ' + String(nextFim).padStart(2,'0') + '/' + String((parseInt(nextOpt.value) % 12) + 1).padStart(2,'0');
    nextOpt.textContent = nextLabel;
    await savePeriodoConfig(nextOpt.value, { label: nextLabel, ini: nextIni, fim: nextFim });
  }
  loadPeriodo();
};

// ─── Init ───
document.getElementById('btnExport').addEventListener('click', exportCSV);
document.getElementById('selPeriodo').addEventListener('change', loadPeriodo);
document.getElementById('cargaDia').addEventListener('input', function() {
  // Guarda a carga no período selecionado (vai ao Firestore ao salvar)
  const ano = document.getElementById('anoCtrl').value;
  const periodo = document.getElementById('selPeriodo').value;
  if (this.value) saveCargaLocal(ano, periodo, this.value);
  tbody.querySelectorAll('tr').forEach(calcRow);
});
document.getElementById('anoCtrl').addEventListener('change', function() {
  const now = new Date();
  const sel = document.getElementById('selPeriodo');
  if (parseInt(this.value) === now.getFullYear()) {
    sel.value = now.getDate() >= 16 ? String(now.getMonth() + 1).padStart(2, '0') : String(now.getMonth() || 12).padStart(2, '0');
  } else { sel.value = '01'; }
  loadPeriodo();
});

// Restaurar labels customizados (localStorage, antes do login)
const sel = document.getElementById('selPeriodo');
Array.from(sel.options).forEach(opt => {
  const cfg = JSON.parse(localStorage.getItem('ponto_periodo_' + opt.value) || 'null');
  if (cfg) opt.textContent = cfg.label;
});
const now = new Date();
sel.value = now.getDate() >= 16 ? String(now.getMonth() + 1).padStart(2, '0') : String(now.getMonth() || 12).padStart(2, '0');

// Restaurar labels customizados do Firestore (após login)
export async function restorePeriodoLabels() {
  const periodos = await loadPeriodoConfigs();
  Array.from(sel.options).forEach(opt => {
    const cfg = periodos[opt.value];
    if (cfg) opt.textContent = cfg.label;
  });
}
window.restorePeriodoLabels = restorePeriodoLabels;

// Tick a cada minuto
let _lastDay = new Date().getDate();
// Calcula ms até o início do próximo minuto (:00 segundos)
function msUntilNextMinute() {
  const now = new Date();
  return (60 - now.getSeconds()) * 1000 - now.getMilliseconds();
}

function tickOnMinute() {
  tbody.querySelectorAll('tr').forEach(calcRow);
  // Verificar notificações a cada minuto
  checkNotifications();
  // Ao virar meia-noite, adicionar o novo dia se for dia útil e período atual
  const now = new Date();
  if (now.getDate() !== _lastDay) {
    _lastDay = now.getDate();
    if (now.getDay() % 6 !== 0) {
      const dia = String(now.getDate());
      const exists = Array.from(tbody.querySelectorAll('tr')).some(tr => tr.querySelectorAll('input[type="text"]')[0].value === dia);
      if (!exists) addRow(dia);
    }
  }
  setTimeout(tickOnMinute, msUntilNextMinute());
}
setTimeout(tickOnMinute, msUntilNextMinute());

window.loadPeriodo = loadPeriodo;

// ========== CONFIGURAÇÕES DE NOTIFICAÇÕES ==========
window.openSettings = async function() {
  const bg = document.getElementById('settingsModalBg');
  document.getElementById('settingsModalTitle').textContent = '⚙️ Configurações de Notificações';
  document.getElementById('settingsModalMsg').textContent = '';

  // Carregar configurações do Firestore (com fallback para localStorage)
  const allSettings = await loadSettings();
  const settings = allSettings.notificationSettings || {};

  // Preencher campos com valores atuais
  setFieldValue('interval_return_enabled', settings.interval_return_enabled ?? true);
  setFieldValue('intervalReturnTime', settings.interval_return_time ?? 60);
  setFieldValue('intervalReturnSafeBefore', settings.interval_return_safe_before ?? 5);

  setFieldValue('daily_load_enabled', settings.daily_load_enabled ?? true);
  setFieldValue('dailyLoadTime', settings.daily_load_time ?? 528);
  setFieldValue('dailyLoadSafeBefore', settings.daily_load_safe_before ?? 5);

  setFieldValue('shift_max_enabled', settings.shift_max_enabled ?? true);
  setFieldValue('shiftMaxTime', settings.shift_max_time ?? 360);
  setFieldValue('shiftMaxSafeBefore', settings.shift_max_safe_before ?? 10);

  setFieldValue('workday_max_enabled', settings.workday_max_enabled ?? true);
  setFieldValue('workdayMaxTime', settings.workday_max_time ?? 600);
  setFieldValue('workdayMaxSafeBefore', settings.workday_max_safe_before ?? 10);

  setFieldValue('min_interval_enabled', settings.min_interval_enabled ?? true);
  setFieldValue('minIntervalTime', settings.min_interval_time ?? 660);
  setFieldValue('minIntervalSafeBefore', settings.min_interval_safe_before ?? 15);

  setFieldValue('he_zero_enabled',      settings.he_zero_enabled      ?? true);
  setFieldValue('he_acum_zero_enabled', settings.he_acum_zero_enabled ?? true);

  bg.classList.add('active');
};

window.closeSettings = function() {
  const bg = document.getElementById('settingsModalBg');
  bg.classList.remove('active');
};

// Converte minutos inteiros em string "HH:MM" para input type="time"
function minToTime(min) {
  if (min == null || isNaN(min)) return '00:00';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

// Converte string "HH:MM" de input type="time" em minutos inteiros
function timeToMinSettings(val) {
  if (!val || !val.includes(':')) return 0;
  const [h, m] = val.split(':').map(Number);
  return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
}

// Mapa de settingId → id do botão toggle no HTML
const TOGGLE_BTN_IDS = {
  interval_return_enabled: 'intervalReturnToggle',
  daily_load_enabled:      'dailyLoadToggle',
  shift_max_enabled:       'shiftMaxToggle',
  workday_max_enabled:     'workdayMaxToggle',
  min_interval_enabled:    'minIntervalToggle',
  he_zero_enabled:         'heZeroToggle',
  he_acum_zero_enabled:    'heAcumZeroToggle',
};

function setFieldValue(id, value) {
  // Botões de toggle — usa mapa explícito para evitar erro de nome
  if (id in TOGGLE_BTN_IDS) {
    const btn = document.getElementById(TOGGLE_BTN_IDS[id]);
    if (btn) {
      const on = value !== false;
      btn.textContent = on ? 'Ligado' : 'Desligado';
      btn.classList.toggle('toggle-on',  on);
      btn.classList.toggle('toggle-off', !on);
    }
    return;
  }

  const input = document.getElementById(id);
  if (input) {
    // Campos de duração principal são type="time" — converter minutos para HH:MM
    if (input.type === 'time') {
      input.value = minToTime(value);
    } else {
      input.value = value;
    }
  }
}

window.toggleSetting = async function(settingId) {
  // Lê do localStorage (já sincronizado com Firestore ao abrir o modal via openSettings)
  const currentValue = localStorage.getItem('ponto_notification_settings');
  let settings = currentValue ? JSON.parse(currentValue) : {};

  // Inverte o valor atual
  settings[settingId] = settings[settingId] === false ? true : !settings[settingId];

  // Persiste localmente e no Firestore
  localStorage.setItem('ponto_notification_settings', JSON.stringify(settings));
  saveNotificationSettings(settings); // fire-and-forget — não aguardar para não bloquear a UI

  // Atualiza apenas o botão clicado diretamente, sem recarregar do Firestore
  setFieldValue(settingId, settings[settingId]);
};

// Renomeado para evitar conflito com o saveSettings importado do storage.js
window.saveNotificationForm = async function() {
  const settings = {};

  // Toggles
  settings.interval_return_enabled = getToggleValue('intervalReturnToggle');
  settings.daily_load_enabled      = getToggleValue('dailyLoadToggle');
  settings.shift_max_enabled       = getToggleValue('shiftMaxToggle');
  settings.workday_max_enabled     = getToggleValue('workdayMaxToggle');
  settings.min_interval_enabled    = getToggleValue('minIntervalToggle');
  settings.he_zero_enabled         = getToggleValue('heZeroToggle');
  settings.he_acum_zero_enabled    = getToggleValue('heAcumZeroToggle');

  // Campos de duração (type="time" → converter HH:MM para minutos)
  settings.interval_return_time = timeToMinSettings(document.getElementById('intervalReturnTime')?.value) || 60;
  settings.daily_load_time      = timeToMinSettings(document.getElementById('dailyLoadTime')?.value)      || 528;
  settings.shift_max_time       = timeToMinSettings(document.getElementById('shiftMaxTime')?.value)       || 360;
  settings.workday_max_time     = timeToMinSettings(document.getElementById('workdayMaxTime')?.value)     || 600;
  settings.min_interval_time    = timeToMinSettings(document.getElementById('minIntervalTime')?.value)    || 660;

  // Campos de antecedência (type="number", permanecem em minutos)
  settings.interval_return_safe_before = parseInt(document.getElementById('intervalReturnSafeBefore')?.value) || 5;
  settings.daily_load_safe_before      = parseInt(document.getElementById('dailyLoadSafeBefore')?.value)      || 5;
  settings.shift_max_safe_before       = parseInt(document.getElementById('shiftMaxSafeBefore')?.value)       || 10;
  settings.workday_max_safe_before     = parseInt(document.getElementById('workdayMaxSafeBefore')?.value)     || 10;
  settings.min_interval_safe_before    = parseInt(document.getElementById('minIntervalSafeBefore')?.value)    || 15;

  localStorage.setItem('ponto_notification_settings', JSON.stringify(settings));
  await saveNotificationSettings(settings);
  // Solicitar permissão de notificação se ainda não foi concedida
  await requestNotificationPermission();
  closeSettings();
};

function getToggleValue(btnId) {
  const btn = document.getElementById(btnId);
  if (btn) return btn.classList.contains('toggle-on');
  return true; // default ligado se botão não encontrado
}

window.resetSettings = async function() {
  const defaults = {
    interval_return_enabled: true,
    interval_return_time: 60,
    interval_return_safe_before: 5,
    daily_load_enabled: true,
    daily_load_time: 528,
    daily_load_safe_before: 5,
    shift_max_enabled: true,
    shift_max_time: 360,
    shift_max_safe_before: 10,
    workday_max_enabled: true,
    workday_max_time: 600,
    workday_max_safe_before: 10,
    min_interval_enabled: true,
    min_interval_time: 660,
    min_interval_safe_before: 15,
    he_zero_enabled: true,
    he_acum_zero_enabled: true,
  };
  
  localStorage.setItem('ponto_notification_settings', JSON.stringify(defaults));
  await saveNotificationSettings(defaults);
  await openSettings();
};
