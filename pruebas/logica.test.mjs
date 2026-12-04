// Correr desde app/:  node --test pruebas/logica.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { iso, deIso, lunes, diasEntre, fmtRx, fmtSets, fmtPeso, sigUnidad, validar, completo, consejo, metrica, mejorMarca, records, sigRot, csv, nombreArchivo, maqDe, velMedia, validarCardio, fmtCardio, leerPantalla } from '../logica.js';

const rx = { series: 3, min: 8, max: 10, unidad: 'reps' };
const fuerza = (fecha, sesion, ejercicios, extra = {}) => ({ id: fecha + sesion, fecha, tipo: 'fuerza', sesion, min: 35, ejercicios, ...extra });
const ej = (id, sets, extra = {}) => ({ id, patron: 'sentadilla', unidad: 'reps', series: 3, min: 8, max: 10, sets, ...extra });

test('fechas: lunes de la semana y días entre fechas', () => {
  assert.equal(iso(lunes(deIso('2026-11-15'))), '2026-11-09');   // domingo
  assert.equal(iso(lunes(deIso('2026-11-09'))), '2026-11-09');   // lunes
  assert.equal(diasEntre(deIso('2026-10-30'), deIso('2026-11-02')), 3);
});

test('prescripción y series se muestran en la unidad del equipo', () => {
  assert.equal(fmtRx({ series: 3, min: 8, max: 12, unidad: 'reps', por_lado: 'pierna' }), '3 × 8–12 c/p');
  assert.equal(fmtRx({ series: 3, min: 40, max: 40, unidad: 's' }), '3 × 40 s');
  assert.equal(fmtSets([{ kg: 40, reps: 10 }, { kg: 40, reps: 9 }], 'reps'), '40 kg × 10, 9');
  assert.equal(fmtSets([{ kg: 90, reps: 10 }], 'reps', 'lb'), '90 lb × 10');
  assert.equal(fmtSets([{ kg: 7, reps: 12 }, { kg: 8, reps: 10 }], 'reps', 'n'), '7×12, 8×10 (placa)');
  assert.equal(fmtSets([{ kg: null, reps: 8 }], 'reps'), '8');
  assert.equal(fmtPeso(12.5, 'kg'), '12,5 kg');
  assert.equal(fmtPeso(6, 'n'), 'placa 6');
});

test('las unidades rotan kilos, libras, placa', () => {
  assert.deepEqual(['kg', 'lb', 'n'].map(sigUnidad), ['lb', 'n', 'kg']);
});

test('validación ataja valores imposibles', () => {
  assert.ok(validar('peso', 0, 'kg'));
  assert.ok(validar('peso', 220, 'lb'));
  assert.ok(!validar('peso', 600, 'kg'));
  assert.ok(!validar('peso', 80, 'n'));
  assert.ok(!validar('peso', NaN, 'kg'));
  assert.ok(validar('reps', 12));
  assert.ok(!validar('reps', 0));
  assert.ok(!validar('reps', 500));
  assert.ok(!validar('reps', 8.5));
  assert.ok(validar('s', 40));
  assert.ok(!validar('s', 3600));
});

test('progresión: avisa solo cuando todas las series llegan al tope', () => {
  const tope = [{ kg: 40, reps: 10 }, { kg: 40, reps: 10 }, { kg: 40, reps: 10 }];
  assert.ok(completo(tope, rx));
  assert.match(consejo(tope, rx), /subí el peso/);
  assert.match(consejo(tope, rx, 'n'), /subí una placa/);
  assert.equal(consejo([{ kg: 40, reps: 10 }, { kg: 40, reps: 10 }, { kg: 40, reps: 9 }], rx), null);
  assert.equal(consejo(tope.slice(0, 2), rx), null);                       // faltó una serie
  assert.match(consejo([{ kg: null, reps: 10 }, { kg: null, reps: 10 }, { kg: null, reps: 10 }], rx), /más lento/);
});

test('métrica del gráfico según unidad', () => {
  assert.deepEqual(metrica(ej('a', [{ kg: 60, reps: 10 }])), { v: 80, u: 'kg', t: 'Fuerza estimada (1RM)' });
  assert.equal(metrica(ej('a', [{ kg: 90, reps: 10 }], { u: 'lb' })).u, 'lb');
  assert.equal(metrica(ej('a', [{ kg: 6, reps: 10 }], { u: 'n' })).u, 'puntos');
  assert.deepEqual(metrica(ej('a', [{ kg: null, reps: 8 }, { kg: null, reps: 11 }])), { v: 11, u: 'reps', t: 'Mejor serie' });
  assert.equal(metrica(ej('a', [{ kg: 22, reps: 40 }], { unidad: 's' })).v, 22);
});

test('récords: superan la marca previa en la misma unidad, y la primera vez no cuenta', () => {
  const previos = [fuerza('2026-11-02', 'A', [ej('sq', [{ kg: 40, reps: 10 }])])];
  assert.deepEqual(records(fuerza('2026-11-09', 'A', [ej('sq', [{ kg: 40, reps: 11 }]), ej('nuevo', [{ kg: 10, reps: 10 }])]), previos), ['sq']);
  assert.deepEqual(records(fuerza('2026-11-09', 'A', [ej('sq', [{ kg: 40, reps: 10 }])]), previos), []);
  // 90 lb no se compara con 40 kg: en libras es la primera vez
  assert.deepEqual(records(fuerza('2026-11-09', 'A', [ej('sq', [{ kg: 90, reps: 10 }], { u: 'lb' })]), previos), []);
  assert.equal(mejorMarca(previos, 'sq', 'reps', 'kg').set.reps, 10);
  assert.equal(mejorMarca(previos, 'sq', 'reps', 'lb'), null);
});

test('rotación: sigue con la próxima y arranca por la primera', () => {
  assert.equal(sigRot(['A', 'B', 'C'], undefined), 'A');
  assert.equal(sigRot(['A', 'B', 'C'], 'A'), 'B');
  assert.equal(sigRot(['A', 'B', 'C'], 'C'), 'A');
});

test('planilla CSV: una fila por serie, coma decimal y sin fórmulas', () => {
  const out = csv([
    fuerza('2026-11-09', 'A', [ej('sq', [{ kg: 42.5, reps: 10 }], { u: 'lb' })], { nota: '=SUMA(A1); "ojo"' }),
    { id: 'c', fecha: '2026-11-10', tipo: 'cardio', sesion: 'T1', min: 45 },
    { id: 'd', fecha: '2026-11-11', tipo: 'cardio', sesion: 'Z15', min: 15, maquina: 'caminata', km: 1.2, vel: 4.8, incl: 8 },
  ], id => 'Sentadilla', id => 'Zona 2');
  const filas = out.replace('﻿', '').trim().split('\r\n');
  assert.equal(filas.length, 4);
  assert.equal(filas[0].split(';').length, 17);
  assert.equal(filas[1], `2026-11-09;fuerza;A;Sentadilla;1;42,5;lb;10;repeticiones;35;"'=SUMA(A1); ""ojo""";;;;;;`);
  assert.equal(filas[2], '2026-11-10;cardio;Zona 2;;;;;;;45;;;;;;;');
  assert.equal(filas[3], '2026-11-11;cardio;Zona 2;;;;;;;15;;Caminata inclinada;1,2;4,8;8;;');
});

test('leer pantalla: cinta Life Fitness con millas y ritmo', () => {
  // posiciones aproximadas de la foto de la cinta (valores arriba, etiquetas abajo, en columnas)
  const w = (text, x0, y0, x1, y1) => ({ text, x0, y0, x1, y1 });
  const words = [
    w('You', 550, 785, 600, 815), w('have', 605, 785, 670, 815), w('completed', 675, 785, 810, 815),
    w('137', 272, 870, 358, 918), w('Calories', 276, 930, 350, 952),
    w('0.77', 487, 866, 590, 914), w('Distance', 489, 927, 580, 950), w('(mi)', 584, 927, 612, 950),
    w('15:01', 706, 862, 832, 910), w('Time', 705, 922, 752, 945), w('Elapsed', 756, 922, 830, 945), w('(min)', 834, 922, 880, 945),
    w('14:59', 708, 956, 838, 1003), w('Time', 708, 1015, 752, 1038), w('Remain', 756, 1015, 830, 1038), w('(min)', 834, 1015, 880, 1038),
    w('19:24', 925, 858, 1058, 906), w('Avg', 922, 918, 958, 941), w('Pace', 962, 918, 1006, 941), w('(min/mi)', 1010, 918, 1097, 941),
    w('151', 1150, 853, 1236, 900), w('Avg', 1146, 914, 1182, 937), w('HR', 1186, 914, 1212, 937), w('(bpm)', 1216, 914, 1278, 937),
  ];
  const r = leerPantalla(words);
  assert.equal(r.kcal, 137);
  assert.equal(r.km, 1.24);       // 0,77 mi
  assert.equal(r.uDist, 'mi');
  assert.equal(r.min, 15);        // 15:01, no el tiempo restante
  assert.equal(r.vel, 5);         // 19:24 min/mi ≈ 3,09 mph ≈ 5 km/h
  assert.equal(r.fc, 151);
  assert.equal(r.incl, undefined);
  assert.deepEqual(leerPantalla([w('hola', 0, 0, 10, 10)]), {});
});

test('cardio: máquina sugerida, datos válidos y velocidad media', () => {
  assert.equal(maqDe('Elíptica'), 'eliptica');
  assert.equal(maqDe('Elíptica 25 + cinta inclinada 25'), null);
  assert.equal(maqDe('Cinta inclinada'), 'caminata');
  assert.equal(velMedia(2, 15), 8);
  assert.equal(velMedia(0, 15), null);
  assert.ok(validarCardio('km', 2.4));
  assert.ok(!validarCardio('km', 0));
  assert.ok(validarCardio('incl', 0));
  assert.ok(!validarCardio('incl', 45));
  assert.ok(!validarCardio('vel', NaN));
  assert.equal(fmtCardio({ maquina: 'bici', km: 5.5, vel: 22 }), 'Bicicleta · 5,5 km · 22 km/h');
  assert.equal(fmtCardio({}), '');
});

test('nombres de archivo seguros', () => {
  assert.equal(nombreArchivo('rutina-respaldo', '2026-11-15', 'json'), 'rutina-respaldo-2026-11-15.json');
  assert.equal(nombreArchivo('../Mi Rutina', '2026-11-15', 'csv'), 'mi-rutina-2026-11-15.csv');
});

test('camino completo: registrar dos sesiones y ver sugerencia, récord y rotación', () => {
  const s1 = fuerza('2026-11-09', 'A', [ej('sq', [{ kg: 40, reps: 10 }, { kg: 40, reps: 10 }, { kg: 40, reps: 10 }])]);
  assert.match(consejo(s1.ejercicios[0].sets, rx), /subí/);              // la próxima vez sube
  const s2 = fuerza('2026-11-11', sigRot(['A', 'B', 'C'], s1.sesion), [ej('sq', [{ kg: 42.5, reps: 8 }, { kg: 42.5, reps: 8 }, { kg: 42.5, reps: 8 }])]);
  assert.equal(s2.sesion, 'B');
  assert.deepEqual(records(s2, [s1]), ['sq']);                           // 42,5 × 8 supera a 40 × 10
  assert.equal(consejo(s2.ejercicios[0].sets, rx), null);                // con el peso nuevo todavía no llegó al tope
});

import { enCategoria, tipoValido, migrarSesiones } from '../logica.js';
import { readFileSync } from 'node:fs';
const R = JSON.parse(readFileSync(new URL('../rutina.json', import.meta.url)));

test('grilla: pierna baja a 21 series y aparecen hombro lateral, espalda alta y brazos', () => {
  const series = {};
  for (const s of Object.values(R.sesiones)) for (const it of s.superseries.flat()) series[it.patron] = (series[it.patron] || 0) + it.series;
  assert.equal(series.sentadilla + series.bisagra + series.una_pierna, 21);
  assert.equal(series.una_pierna, 3);
  assert.equal(series.hombro_lateral, 3);
  assert.equal(series.espalda_alta, 3);
  assert.deepEqual(R.sesiones.A.opcional.map(i => i.patron), ['biceps', 'triceps']);
  assert.deepEqual(R.sesiones.C.opcional.map(i => i.patron), ['biceps', 'triceps']);
  assert.notEqual(R.sesiones.A.opcional[0].ejercicio, R.sesiones.C.opcional[0].ejercicio);   // variante distinta
});

test('cada slot tiene alternativas del mismo patrón con equipo del gimnasio', () => {
  const E = R.ejercicios, hay = x => x.equipo.every(q => R.equipo_disponible.includes(q));
  for (const s of Object.values(R.sesiones)) for (const it of [...s.superseries.flat(), ...(s.opcional || [])]) {
    assert.ok(enCategoria(E[it.ejercicio], it.patron), `${it.ejercicio} no encaja en ${it.patron}`);
    const alt = Object.entries(E).filter(([id, x]) => id !== it.ejercicio && enCategoria(x, it.patron) && tipoValido(it.patron, x) && hay(x));
    assert.ok(alt.length >= 2, `${it.codigo} ${it.patron}: solo ${alt.length} alternativas`);
  }
  assert.ok(enCategoria(E.jalon_1brazo, 'tiron') && enCategoria(E.jalon_1brazo, 'espalda_alta'));
  assert.ok(!tipoValido('empuje', E.lateral) && tipoValido('hombro_lateral', E.lateral));
});

test('migración: conserva lo elegido con Cambiar donde el slot no cambió de patrón', () => {
  const vieja = structuredClone(R.sesiones);
  vieja.A.superseries[0][0] = { ...vieja.A.superseries[0][0], ejercicio: 'goblet', min: 10, max: 12 };   // A1 cambiado a mano
  vieja.A.superseries[2][0] = { codigo: 'C1', ejercicio: 'zancada', patron: 'una_pierna', series: 3, min: 8, max: 12, unidad: 'reps', por_lado: 'pierna' };
  const m = migrarSesiones(vieja, R.sesiones, R.ejercicios);
  assert.equal(m.A.superseries[0][0].ejercicio, 'goblet');            // se conserva
  assert.equal(m.A.superseries[2][0].ejercicio, 'lateral');           // la zancada no encaja en hombro lateral
  assert.equal(m.A.superseries[2][0].patron, 'hombro_lateral');
  assert.equal(migrarSesiones(structuredClone(R.sesiones), R.sesiones, R.ejercicios), null);   // sin personalizar: nada que guardar
});
