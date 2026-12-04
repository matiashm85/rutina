/* Lógica pura de la app: sin DOM ni almacenamiento, para poder probarla con `node --test pruebas/logica.test.mjs`. */

/* ---------- Fechas ---------- */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const deIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const lunes = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const diasEntre = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);

/* ---------- Unidades de carga ----------
   Cada ejercicio se carga en la unidad que muestra el equipo: kilos, libras o el número de placa
   cuando la máquina no dice cuánto pesa. Nunca se convierte: la progresión compara contra el mismo equipo. */
export const UNIDADES = {
  kg: { t: 'kg', nombre: 'kilos', max: 500 },
  lb: { t: 'lb', nombre: 'libras', max: 1100 },
  n: { t: 'placa', nombre: 'número de placa', max: 60 },
};
export const sigUnidad = u => ({ kg: 'lb', lb: 'n', n: 'kg' })[u] || 'lb';
export const fmtNum = k => String(Math.round(k * 100) / 100).replace('.', ',');
export const fmtPeso = (k, u = 'kg') => u === 'n' ? `placa ${fmtNum(k)}` : `${fmtNum(k)} ${u}`;

/* ---------- Prescripción y series ---------- */
export const fmtRx = it => `${it.series} × ${it.min === it.max ? it.min : it.min + '–' + it.max}${it.unidad === 's' ? ' s' : ''}${it.por_lado ? (it.por_lado === 'pierna' ? ' c/p' : ' c/l') : ''}`;
export function fmtSets(sets, unidad, u = 'kg') {
  const s = unidad === 's' ? ' s' : '';
  const ks = sets.map(x => x.kg).filter(k => k != null);
  if (!ks.length) return sets.map(x => x.reps + s).join(', ');
  if (ks.every(k => k === ks[0])) return `${fmtPeso(ks[0], u)} × ${sets.map(x => x.reps + s).join(', ')}`;
  return sets.map(x => `${fmtNum(x.kg)}×${x.reps}`).join(', ') + ` (${UNIDADES[u].t}${s ? ', s' : ''})`;
}

/* Límites razonables para atajar un dedo de más. tipo: 'peso' | 'reps' | 's' */
export function validar(tipo, v, u = 'kg') {
  if (!Number.isFinite(v)) return false;
  if (tipo === 'peso') return v >= 0 && v <= UNIDADES[u].max;
  if (tipo === 's') return v >= 1 && v <= 600;
  return Number.isInteger(v) && v >= 1 && v <= 100;
}

/* ---------- Progresión ---------- */
export const completo = (sets, rx) => sets.length >= rx.series && sets.slice(0, rx.series).every(s => s.reps >= rx.max);
export function consejo(sets, rx, u = 'kg') {
  if (!completo(sets, rx)) return null;
  if (!sets.some(s => s.kg != null)) return 'Llegaste al tope: hacelo más lento o con pausa';
  const subi = u === 'n' ? 'subí una placa' : 'subí el peso un escalón';
  return rx.unidad === 's' ? `Aguantaste el tiempo completo: ${subi}` : `Llegaste al tope del rango: ${subi}`;
}

/* Valor comparable de una serie: con carga, carga × (1 + reps/30) (Epley); sin carga, repeticiones o segundos. */
const valorSet = (s, unidad, conPeso) => !conPeso ? s.reps : unidad === 's' ? (s.kg || 0) : (s.kg || 0) * (1 + s.reps / 30);
export function metrica(e) {
  const u = e.u || 'kg', conPeso = e.sets.some(s => s.kg > 0);
  const v = Math.round(Math.max(...e.sets.map(s => valorSet(s, e.unidad, conPeso))) * 10) / 10;
  if (!conPeso) return e.unidad === 's' ? { v, u: 's', t: 'Mejor tiempo' } : { v, u: 'reps', t: 'Mejor serie' };
  if (e.unidad === 's') return { v, u: UNIDADES[u].t, t: 'Carga usada' };
  return u === 'n' ? { v, u: 'puntos', t: 'Índice de carga (placa y repeticiones)' } : { v, u, t: 'Fuerza estimada (1RM)' };
}
const mismoEq = (e, id, unidad, u) => e.id === id && e.unidad === unidad && (e.u || 'kg') === u;
/* Mejor marca histórica de un ejercicio en una unidad: { v, fecha, set } o null. */
export function mejorMarca(logs, id, unidad, u = 'kg') {
  let m = null;
  for (const l of logs) if (l.tipo === 'fuerza') for (const e of l.ejercicios) if (mismoEq(e, id, unidad, u)) {
    const conPeso = e.sets.some(s => s.kg > 0);
    for (const s of e.sets) { const v = valorSet(s, e.unidad, conPeso); if (!m || v > m.v) m = { v, fecha: l.fecha, set: s }; }
  }
  return m;
}
/* Ejercicios de una sesión que superan la mejor marca previa. La primera vez de un ejercicio no cuenta. */
export function records(log, previos) {
  const out = [];
  for (const e of log.ejercicios) {
    const antes = mejorMarca(previos, e.id, e.unidad, e.u || 'kg');
    const hoy = mejorMarca([{ tipo: 'fuerza', fecha: log.fecha, ejercicios: [e] }], e.id, e.unidad, e.u || 'kg');
    if (antes && hoy && hoy.v > antes.v + 1e-9) out.push(e.id);
  }
  return out;
}

/* ---------- Rotación ---------- */
export const sigRot = (orden, ultimo) => orden[(orden.indexOf(ultimo) + 1) % orden.length];
/* ---------- Cardio: máquina y datos de la pantalla ---------- */
export const MAQUINAS = {
  eliptica: 'Elíptica',
  bici: 'Bicicleta',
  trote: 'Trotar',
  caminata: 'Caminata inclinada',
};
/* Límites razonables para cada dato que muestra la máquina. */
const LIM_CARDIO = { min: [1, 300], km: [0.01, 100], vel: [0.5, 40], incl: [0, 30], kcal: [1, 3000], fc: [40, 220] };
export const validarCardio = (campo, v) => Number.isFinite(v) && v >= LIM_CARDIO[campo][0] && v <= LIM_CARDIO[campo][1];
/* Velocidad media en km/h a partir de la distancia y los minutos. */
export const velMedia = (km, min) => km > 0 && min > 0 ? Math.round(km / (min / 60) * 10) / 10 : null;
/* Máquina sugerida según el equipo del cardio planificado (la elíptica de 15 min, el cardio largo). */
export function maqDe(equip = '') {
  const e = equip.toLowerCase();
  if (e.includes('líptica') && e.includes('cinta')) return null;   // combinado: que elija
  if (e.includes('cinta')) return 'caminata';
  if (e.includes('bici')) return 'bici';
  if (e.includes('líptica')) return 'eliptica';
  return null;
}
/* ---------- Leer la pantalla de la máquina (palabras de un OCR con su posición) ----------
   Cada dato se busca por su etiqueta ("Calories", "Distance (mi)", "Time Elapsed", "Avg Pace (min/mi)",
   "Avg HR", "Speed", "Incline") y se toma el número más cercano justo arriba, o a la izquierda en la misma línea.
   Devuelve todo en km, km/h y minutos. words: [{ text, x0, y0, x1, y1 }] */
export const MI = 1.609344;
const ETIQUETAS = [
  ['kcal', /^(calor|kcal|cal$)/i],
  ['dist', /^(distan|dist$)/i],
  ['min', /^(elapsed|transcurr|duraci|workout)/i],
  ['ritmo', /^(pace|ritmo)/i],
  ['fc', /^(hr|bpm|heart|pulso|fc$)/i],
  ['vel', /^(speed|veloc|mph$)/i],
  ['incl', /^(incline|inclin|grade)/i],
];
const NUM = /^\d{1,4}([.,:]\d{1,2})?$/;
const aMin = s => { const m = s.match(/^(\d+):(\d{2})$/); return m ? +m[1] + +m[2] / 60 : parseFloat(s.replace(',', '.')); };
export function leerPantalla(words) {
  const ws = words.map(w => ({ ...w, t: String(w.text || '').trim().replace(/[^\w.,:/()%]/g, '') })).filter(w => w.t);
  const nums = ws.filter(w => NUM.test(w.t));
  const usados = new Set(), out = {};
  const unidadJunto = l => {
    const h = l.y1 - l.y0, vec = ws.filter(w => w !== l && Math.abs((w.y0 + w.y1) / 2 - (l.y0 + l.y1) / 2) < h && w.x0 >= l.x0 && w.x0 - l.x1 < h * 8);
    const txt = vec.map(w => w.t.toLowerCase()).join(' ') + ' ' + l.t.toLowerCase();
    return /mi\b|mph|\/mi/.test(txt) ? 'mi' : /km/.test(txt) ? 'km' : null;
  };
  for (const [campo, re] of ETIQUETAS) {
    if (out[campo] != null) continue;
    for (const l of ws.filter(w => re.test(w.t))) {
      const h = l.y1 - l.y0, cx = (l.x0 + l.x1) / 2;
      let mejor = null, dist = Infinity;
      for (const n of nums) {
        if (usados.has(n)) continue;
        const ncx = (n.x0 + n.x1) / 2, arriba = n.y1 <= l.y0 + h * .5 && l.y0 - n.y1 < h * 4 && ncx > l.x0 - h * 3 && n.x0 < l.x1 + h;
        const izq = Math.abs((n.y0 + n.y1) / 2 - (l.y0 + l.y1) / 2) < h && n.x1 <= l.x0 && l.x0 - n.x1 < h * 6;
        const d = arriba ? (l.y0 - n.y1) + Math.abs(ncx - cx) * .3 : izq ? (l.x0 - n.x1) + h * 2 : Infinity;
        if (d < dist) { dist = d; mejor = n; }
      }
      if (!mejor) continue;
      usados.add(mejor);
      const u = unidadJunto(l), v = mejor.t;
      if (campo === 'min') out.min = Math.round(aMin(v));
      else if (campo === 'ritmo') { const p = aMin(v); if (p > 0) { out.vel = Math.round(60 / p * (u === 'mi' ? MI : 1) * 10) / 10; out.uDist ??= u; } }
      else if (campo === 'dist') { const x = parseFloat(v.replace(',', '.')); out.km = Math.round(x * (u === 'mi' ? MI : 1) * 100) / 100; out.uDist = u; }
      else if (campo === 'vel') out.vel = Math.round(parseFloat(v.replace(',', '.')) * (u === 'mi' ? MI : 1) * 10) / 10;
      else out[campo] = parseFloat(v.replace(',', '.'));
      break;
    }
  }
  for (const c of ['min', 'km', 'vel', 'incl', 'kcal', 'fc']) if (out[c] != null && !validarCardio(c, out[c])) delete out[c];
  return out;
}

/* "Elíptica · 2,1 km · 8,4 km/h · 3 %" con lo que se haya cargado. */
export function fmtCardio(l) {
  const p = [];
  if (l.maquina) p.push(MAQUINAS[l.maquina] || l.maquina);
  if (l.km != null) p.push(`${fmtNum(l.km)} km`);
  if (l.vel != null) p.push(`${fmtNum(l.vel)} km/h`);
  if (l.incl != null) p.push(`${fmtNum(l.incl)} % de inclinación`);
  if (l.kcal != null) p.push(`${fmtNum(l.kcal)} kcal`);
  if (l.fc != null) p.push(`FC ${fmtNum(l.fc)}`);
  return p.join(' · ');
}

/* ---------- Exportar a planilla ---------- */
const celda = v => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;   // que la planilla no lo tome como fórmula
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/* Una fila por serie de fuerza y una por sesión de cardio. Separador ; y coma decimal, como espera una planilla en español. */
export function csv(logs, nombreEj = id => id, nombreCardio = id => id) {
  const filas = [['fecha', 'tipo', 'sesion', 'ejercicio', 'serie', 'carga', 'unidad_carga', 'repeticiones_o_segundos', 'medida', 'minutos', 'nota', 'maquina', 'distancia_km', 'velocidad_kmh', 'inclinacion_pct', 'kcal_maquina', 'fc_promedio']];
  const dec = v => v == null ? '' : String(v).replace('.', ',');
  for (const l of logs) {
    if (l.tipo === 'cardio') { filas.push([l.fecha, 'cardio', nombreCardio(l.sesion), '', '', '', '', '', '', l.min, l.nota || '', l.maquina ? MAQUINAS[l.maquina] || l.maquina : '', dec(l.km), dec(l.vel), dec(l.incl), dec(l.kcal), dec(l.fc)]); continue; }
    const resto = [l.nota || '', '', '', '', '', '', ''];
    if (!l.ejercicios.length) filas.push([l.fecha, 'fuerza', l.sesion, '', '', '', '', '', '', l.min, ...resto]);
    for (const e of l.ejercicios) e.sets.forEach((s, i) => filas.push([l.fecha, 'fuerza', l.sesion, nombreEj(e.id), i + 1, dec(s.kg), s.kg == null ? '' : UNIDADES[e.u || 'kg'].t, s.reps, e.unidad === 's' ? 'segundos' : 'repeticiones', l.min, ...resto]));
  }
  return '﻿' + filas.map(f => f.map(celda).join(';')).join('\r\n') + '\r\n';
}
export const nombreArchivo = (base, fecha, ext) => `${base}-${fecha}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') + '.' + ext;

/* ---------- Slots de la rutina ----------
   Un ejercicio sirve en un slot si su categoría es el patrón del slot, o si lo lista en `tambien`
   (por ejemplo, el jalón vale como tirón y como espalda alta). */
export const enCategoria = (x, p) => x.categoria === p || (x.tambien || []).includes(p);
/* Slots de los 6 patrones del método: compuestos (o core y cargadas). Slots de torso y brazos agregados: cualquier tipo. */
export const SLOTS_LIBRES = ['hombro_lateral', 'espalda_alta', 'biceps', 'triceps'];
export function tipoValido(patron, x) {
  if (SLOTS_LIBRES.includes(patron)) return true;
  if (patron === 'core_brazos') return x.tipo === 'core' || x.tipo === 'cargada';
  return x.tipo === 'compuesto';
}
const itemsDe = s => [...s.superseries.flat(), ...(s.opcional || [])];
/* Lleva una rutina personalizada con "Cambiar" a una estructura nueva: cada slot toma la estructura nueva,
   pero conserva el ejercicio elegido si sigue en el mismo código y encaja en el patrón del slot.
   Devuelve null si el resultado es igual a la rutina nueva (no queda nada personalizado). */
export function migrarSesiones(propias, nuevas, ejercicios) {
  const out = structuredClone(nuevas);
  let cambia = false;
  for (const k of Object.keys(out)) {
    const viejo = propias?.[k] ? itemsDe(propias[k]) : [];
    for (const it of itemsDe(out[k])) {
      const o = viejo.find(v => v.codigo === it.codigo);
      if (!o || o.ejercicio === it.ejercicio || !ejercicios[o.ejercicio] || !enCategoria(ejercicios[o.ejercicio], it.patron)) continue;
      for (const c of ['ejercicio', 'unidad', 'min', 'max', 'series_reps']) it[c] = o[c];
      if (o.por_lado) it.por_lado = o.por_lado; else delete it.por_lado;
      cambia = true;
    }
  }
  return cambia ? out : null;
}
