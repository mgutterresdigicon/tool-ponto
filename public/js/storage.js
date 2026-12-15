import { doc, getDoc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { state } from "./state.js";

function getKey(ano, periodo) { return `${ano}_${periodo}`; }
function cargaKey(ano, periodo) { return `pontoCarga${ano}_${periodo}`; }

export const CARGA_PADRAO = '08:48';

let activeListener = null;

// cargaDia é opcional: se omitida, o valor já gravado no documento é preservado (merge).
export async function savePeriodo(ano, periodo, rows, cargaDia) {
  const uid = state.currentUser?.uid;
  localStorage.setItem(`ponto${ano}_${periodo}`, JSON.stringify(rows));
  const payload = { data: JSON.stringify(rows) };
  if (cargaDia) {
    payload.cargaDia = cargaDia;
    localStorage.setItem(cargaKey(ano, periodo), cargaDia);
  }
  if (uid) {
    await setDoc(doc(db, "pontos", uid, "periodos", getKey(ano, periodo)), payload, { merge: true });
  }
}

// Retorna { rows, cargaDia } ou null. cargaDia é null se o período nunca teve carga salva.
export async function loadPeriodoData(ano, periodo) {
  const uid = state.currentUser?.uid;
  if (uid) {
    const snap = await getDoc(doc(db, "pontos", uid, "periodos", getKey(ano, periodo)));
    if (snap.exists()) {
      const d = snap.data();
      const rows = JSON.parse(d.data);
      localStorage.setItem(`ponto${ano}_${periodo}`, JSON.stringify(rows));
      if (d.cargaDia) localStorage.setItem(cargaKey(ano, periodo), d.cargaDia);
      return { rows, cargaDia: d.cargaDia || null };
    }
  }
  const raw = localStorage.getItem(`ponto${ano}_${periodo}`);
  return raw ? { rows: JSON.parse(raw), cargaDia: localStorage.getItem(cargaKey(ano, periodo)) } : null;
}

// Carga salva de um período (localStorage, depois Firestore). null se não houver.
async function getCargaSalva(ano, periodo) {
  const local = localStorage.getItem(cargaKey(ano, periodo));
  if (local) return local;
  const uid = state.currentUser?.uid;
  if (!uid) return null;
  const snap = await getDoc(doc(db, "pontos", uid, "periodos", getKey(ano, periodo)));
  const c = snap.exists() ? snap.data().cargaDia : null;
  if (c) localStorage.setItem(cargaKey(ano, periodo), c);
  return c || null;
}

// Herda a carga do período anterior mais recente que tenha uma salva (até 12 para trás).
export async function getCargaHerdada(ano, periodo) {
  let y = parseInt(ano), m = parseInt(periodo);
  for (let i = 0; i < 12; i++) {
    m--;
    if (m < 1) { m = 12; y--; }
    const c = await getCargaSalva(y, String(m).padStart(2, '0'));
    if (c) return c;
  }
  return CARGA_PADRAO;
}

export function saveCargaLocal(ano, periodo, cargaDia) {
  localStorage.setItem(cargaKey(ano, periodo), cargaDia);
}

export function getCargaLocal(ano, periodo) {
  return localStorage.getItem(cargaKey(ano, periodo));
}

export function listenPeriodo(ano, periodo, onChange) {
  if (activeListener) { activeListener(); activeListener = null; }
  const uid = state.currentUser?.uid;
  if (!uid) return;
  activeListener = onSnapshot(doc(db, "pontos", uid, "periodos", getKey(ano, periodo)), (snap) => {
    if (snap.exists()) {
      const d = snap.data();
      const rows = JSON.parse(d.data);
      localStorage.setItem(`ponto${ano}_${periodo}`, JSON.stringify(rows));
      if (d.cargaDia) localStorage.setItem(cargaKey(ano, periodo), d.cargaDia);
      if (onChange) onChange(rows, d.cargaDia || null);
    }
  });
}

export async function saveSettings(settings) {
  const uid = state.currentUser?.uid;
  if (uid) {
    await setDoc(doc(db, "config", uid, "data", "ponto_settings"), settings);
  }
  localStorage.setItem('ponto_settings', JSON.stringify(settings));
}

export async function saveNotificationSettings(settings) {
  const uid = state.currentUser?.uid;
  if (uid) {
    await setDoc(doc(db, "config", uid, "data", "ponto_notification_settings"), settings);
  }
  localStorage.setItem('ponto_notification_settings', JSON.stringify(settings));
}

export async function loadSettings() {
  const uid = state.currentUser?.uid;
  let pontoSettings = null;
  let notificationSettings = null;

  if (uid) {
    // Sempre prioriza o Firestore quando logado (garante sync entre dispositivos)
    const [pontoSnap, notifSnap] = await Promise.all([
      getDoc(doc(db, "config", uid, "data", "ponto_settings")),
      getDoc(doc(db, "config", uid, "data", "ponto_notification_settings")),
    ]);

    if (pontoSnap.exists()) {
      pontoSettings = pontoSnap.data();
      localStorage.setItem('ponto_settings', JSON.stringify(pontoSettings));
    }

    if (notifSnap.exists()) {
      notificationSettings = notifSnap.data();
      localStorage.setItem('ponto_notification_settings', JSON.stringify(notificationSettings));
    }
  }

  // Fallback para localStorage quando offline ou não logado
  if (!pontoSettings) {
    const raw = localStorage.getItem('ponto_settings');
    if (raw) pontoSettings = JSON.parse(raw);
  }
  if (!notificationSettings) {
    const raw = localStorage.getItem('ponto_notification_settings');
    if (raw) notificationSettings = JSON.parse(raw);
  }

  return { ...pontoSettings, notificationSettings };
}

export async function savePeriodoConfig(mes, cfg) {
  localStorage.setItem('ponto_periodo_' + mes, JSON.stringify(cfg));
  const settings = await loadSettings();
  settings.periodos = settings.periodos || {};
  settings.periodos[mes] = cfg;
  await saveSettings(settings);
}

export async function loadPeriodoConfigs() {
  const settings = await loadSettings();
  const periodos = settings.periodos || {};
  Object.entries(periodos).forEach(([mes, cfg]) => {
    localStorage.setItem('ponto_periodo_' + mes, JSON.stringify(cfg));
  });
  return periodos;
}
