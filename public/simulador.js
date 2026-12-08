// Simulador de programa. El navegador solo guarda códigos, marcas y GOE: los valores y las reglas los calcula el servidor.
(function () {
  const $ = (id) => document.getElementById(id);
  const CLAVE = 'bladesinsight.simulador';            // borradores del paso «Armar»
  const CLAVE_GUARDADOS = 'bladesinsight.guardados';  // programas con nombre, para «Calificar»
  const csrf = document.body.dataset.csrf;
  let catalogo = [];
  let segmento = 'Corto';
  let programas = { Corto: [], Libre: [] };
  let combo = [];       // saltos ya elegidos de la combinación en curso
  let ocupado = false;  // una petición a la vez, para no mezclar respuestas
  let rechazado = false; // el servidor dijo que la última lista no es válida (400)
  let edicion = null;    // programa guardado que se está editando en «Armar»: { original, elementos }

  try {
    const g = JSON.parse(localStorage.getItem(CLAVE));
    if (g && Array.isArray(g.Corto) && Array.isArray(g.Libre)) programas = { Corto: g.Corto, Libre: g.Libre };
  } catch { /* almacenamiento no disponible o dañado: se empieza en blanco */ }

  let guardados = [];
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_GUARDADOS));
    if (Array.isArray(g)) guardados = g.filter((p) => p && typeof p.nombre === 'string' && Array.isArray(p.elementos));
  } catch { /* igual que arriba */ }

  const almacenar = (clave, valor) => {
    try { localStorage.setItem(clave, JSON.stringify(valor)); return true; } catch { return false; }
  };
  const conSigno = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2);
  const aviso = (msg) => { $('aviso').textContent = msg || ''; $('aviso').hidden = !msg; };
  const crear = (tag, texto, clase) => {
    const e = document.createElement(tag);
    if (texto !== undefined) e.textContent = texto;
    if (clase) e.className = clase;
    return e;
  };

  // ---- Dropdowns en cascada: tipo → elemento → rotaciones o nivel
  function llenar(select, items, valor, texto) {
    select.replaceChildren(...items.map((it) => { const o = crear('option', texto(it)); o.value = valor(it); return o; }));
  }
  const categoria = () => catalogo.find((c) => c.id === $('categoria').value);
  const grupo = () => categoria().grupos.find((g) => g.id === $('grupo').value);
  function cambiarCategoria() {
    llenar($('grupo'), categoria().grupos, (g) => g.id, (g) => g.nombre);
    cambiarGrupo();
    pintarCombo();
  }
  function cambiarGrupo() {
    llenar($('opcion'), grupo().opciones, (o) => o.codigo, (o) => `${o.nombre} (${o.valor.toFixed(2)})`);
  }

  function pintarCombo() {
    $('combo').hidden = $('categoria').value !== 'salto';
    $('combo-actual').textContent = combo.length ? `Combinación en curso: ${combo.join('+')}+…` : '';
    $('euler').disabled = !combo.length;
    if (!combo.length) $('euler').checked = false;
    $('cancelar').hidden = !combo.length;
  }
  const saltoElegido = () => ($('euler').checked ? ['Eu'] : []).concat($('opcion').value);
  function limpiarCombo() { combo = []; $('secuencia').checked = false; pintarCombo(); }

  // ---- Servidor
  async function calcular(tipoPrograma, elementos) {
    const res = await fetch('/simulador/calcular', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ _csrf: csrf, tipoPrograma, elementos }),
    });
    const datos = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(datos.message || 'No se pudo calcular el programa.'), { estado: res.status });
    // Un servidor sin reiniciar tras actualizar el código responde sin los campos que esta pantalla necesita.
    if (typeof datos.puntaje !== 'number' || !datos.duracion)
      throw new Error('El servidor tiene una versión anterior: reinícialo y recarga la página. Tu programa está guardado.');
    return datos;
  }

  /** Calcula y, solo si el servidor acepta la lista, ejecuta `alAceptar`. */
  async function enviar(tipoPrograma, elementos, alAceptar) {
    if (ocupado) return false;
    ocupado = true;
    rechazado = false;
    try {
      alAceptar(await calcular(tipoPrograma, elementos));
      aviso('');
      return true;
    } catch (e) {
      rechazado = e.estado === 400;
      aviso(e.estado === 403 ? 'La página expiró: recárgala. Tu programa está guardado.' : e.message);
      return false;
    } finally { ocupado = false; }
  }

  /** Cambia el borrador del paso «Armar». */
  const aplicar = (elementos) => enviar(segmento, elementos, (r) => {
    // Al editar un guardado no se toca el borrador: los cambios solo se aplican con «Guardar cambios».
    if (edicion) edicion.elementos = elementos;
    else {
      programas[segmento] = elementos;
      almacenar(CLAVE, programas);
    }
    pintar(r);
  });

  // El borrador no lleva GOE (se pone al calificar); al editar un guardado, cada elemento conserva el suyo aunque se mueva.
  const copia = () => (edicion ? edicion.elementos : programas[segmento]).map((e) => ({
    codigo: e.codigo, segundaMitad: e.segundaMitad === true, ...(edicion && { goe: e.goe || 0 }),
  }));

  function boton(texto, etiqueta, accion, clase) {
    const b = crear('button', texto, clase || 'link');
    b.type = 'button';
    b.setAttribute('aria-label', etiqueta);
    b.addEventListener('click', accion);
    return b;
  }

  const minutos = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function pintarTiempo({ estimada, limite, tolerancia }) {
    const exceso = estimada - (limite + tolerancia);
    $('tiempo').max = limite;
    $('tiempo').value = Math.min(estimada, limite);
    $('tiempo-texto').textContent = `≈ ${minutos(estimada)} de ${minutos(limite)} (±${tolerancia} s). ` + (exceso > 0
      ? `Probablemente no cabe: se pasa unos ${exceso} s.`
      : estimada < limite ? `Quedan unos ${limite - estimada} s para transiciones y coreografía.` : 'Queda muy justo.');
    $('tiempo-texto').classList.toggle('danger', exceso > 0);
  }

  /** Aviso del reglamento con su explicación sin jerga debajo. */
  function itemAviso(mensaje, explicacion) {
    const li = crear('li', mensaje);
    if (explicacion) li.append(crear('small', explicacion, 'explicacion'));
    return li;
  }

  function pintar(r) {
    pintarTiempo(r.duracion);
    $('total').textContent = r.total.toFixed(2);
    $('usados').textContent = r.elementos.length;
    $('max').textContent = r.max;
    $('vacio').hidden = r.elementos.length > 0;
    $('vaciar').hidden = r.elementos.length === 0;
    $('completo').hidden = !r.completo;
    for (const id of ['errores', 'faltantes']) {
      $(id).hidden = !r[id].length;
      // Una misma explicación no se repite debajo de varios avisos.
      const vistas = new Set();
      $(id).querySelector('ul').replaceChildren(...r[id].map((m) => {
        const e = r.explicaciones[m];
        const nueva = e && !vistas.has(e);
        vistas.add(e);
        return itemAviso(m, nueva ? e : '');
      }));
    }

    $('programa').replaceChildren(...r.elementos.map((el, i) => {
      const li = document.createElement('li');
      const extra = crear('div', undefined, 'extra');
      const marcas = crear('div', undefined, 'row');
      if (el.tipo === 'Salto') {
        const label = crear('label', undefined, 'check');
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.checked = el.segundaMitad;
        c.addEventListener('change', async () => {
          const n = copia();
          n[i].segundaMitad = c.checked;
          if (!(await aplicar(n))) c.checked = !c.checked;
        });
        label.append(c, ' 2ª mitad');
        marcas.append(label);
        if (el.bonus) marcas.append(crear('span', 'bonus ×1.1', 'muted'));
        if (el.repetido) marcas.append(crear('span', 'repetido ×0.8', 'muted'));
      }
      const mover = (d) => { const n = copia(); [n[i], n[i + d]] = [n[i + d], n[i]]; aplicar(n); };
      const acciones = crear('div', undefined, 'row');
      const subir = boton('↑', `Subir ${el.codigo}`, () => mover(-1));
      const bajar = boton('↓', `Bajar ${el.codigo}`, () => mover(1));
      subir.disabled = i === 0;
      bajar.disabled = i === r.elementos.length - 1;
      acciones.append(subir, bajar, boton('Quitar', `Quitar ${el.codigo}`, () => aplicar(copia().filter((_, j) => j !== i)), 'link danger'));
      extra.append(marcas, acciones);
      const titulo = crear('div');
      titulo.append(crear('strong', el.codigo), crear('small', el.nombre, 'nombre muted'));
      li.append(titulo, crear('span', el.valor.toFixed(2), 'valor'), extra);
      return li;
    }));
  }

  function marcarSegmento(nuevo) {
    segmento = nuevo;
    for (const b of document.querySelectorAll('[data-segmento]')) {
      const activo = b.dataset.segmento === nuevo;
      b.classList.toggle('ghost', !activo);
      b.setAttribute('aria-pressed', String(activo));
    }
  }

  async function elegirSegmento(nuevo) {
    if (ocupado) return;
    const anterior = segmento;
    marcarSegmento(nuevo);
    limpiarCombo();
    // Si lo guardado ya no es válido (p. ej. cambió el catálogo), se descarta ese programa.
    // Ante un fallo de red no se borra nada: se vuelve al segmento que está en pantalla.
    if (await aplicar(copia())) return;
    if (rechazado) await aplicar([]);
    else marcarSegmento(anterior);
  }

  // ---- Paso 2: calificar un programa guardado (orden fijo; solo cambia el GOE)
  const abierto = () => guardados.find((p) => p.id === $('guardado').value);

  function listarGuardados(id) {
    $('sin-guardados').hidden = guardados.length > 0;
    $('calificador').hidden = guardados.length === 0;
    llenar($('guardado'), guardados, (p) => p.id, (p) => `${p.nombre} · ${p.tipo.toLowerCase()}`);
    if (id) $('guardado').value = id;
  }

  function limpiarHoja() {
    $('hoja').replaceChildren();
    $('estado-guardado').textContent = '';
    for (const id of ['hoja-base', 'hoja-goe', 'hoja-puntaje']) $(id).textContent = '—';
  }

  function selectorGoe(el, i) {
    const s = document.createElement('select');
    for (let g = 5; g >= -5; g--) {
      const o = crear('option', g > 0 ? `+${g}` : String(g).replace('-', '−'));
      o.value = g;
      o.selected = g === el.goe;
      s.append(o);
    }
    s.id = `goe-${i}`;
    s.setAttribute('aria-label', `GOE del elemento ${i + 1}, ${el.codigo}`);
    s.addEventListener('change', async () => {
      const p = abierto();
      const elementos = p.elementos.map((e, j) => (j === i ? { ...e, goe: Number(s.value) } : e));
      if (!(await calificar(p, elementos))) s.value = el.goe;
      else $(`goe-${i}`).focus(); // la tabla se vuelve a pintar: se conserva el foco para usar el teclado
    });
    return s;
  }

  function pintarHoja(p, r) {
    $('hoja').replaceChildren(...r.elementos.map((el, i) => {
      const tr = document.createElement('tr');
      const nombre = crear('td');
      nombre.append(crear('strong', el.codigo));
      if (el.bonus) nombre.append(crear('small', ' bonus ×1.1', 'muted'));
      if (el.repetido) nombre.append(crear('small', ' repetido ×0.8', 'muted'));
      nombre.append(crear('small', el.nombre, 'nombre muted'));
      const goe = crear('td');
      goe.append(selectorGoe(el, i));
      tr.append(crear('td', i + 1), nombre, crear('td', el.valor.toFixed(2)), goe,
        crear('td', conSigno(el.puntosGoe)), crear('td', el.puntaje.toFixed(2), 'puntaje'));
      return tr;
    }));
    $('hoja-base').textContent = r.total.toFixed(2);
    $('hoja-goe').textContent = conSigno(r.totalGoe);
    $('hoja-puntaje').textContent = r.puntaje.toFixed(2);
    $('estado-guardado').textContent = r.completo
      ? `Programa ${p.tipo.toLowerCase()} completo y válido.`
      : `Atención: este programa ${p.tipo.toLowerCase()} está incompleto o incumple alguna regla (revísalo en «Armar»).`;
  }

  const calificar = (p, elementos) => enviar(p.tipo, elementos, (r) => {
    p.elementos = elementos;
    const persistido = almacenar(CLAVE_GUARDADOS, guardados);
    pintarHoja(p, r);
    if (!persistido) $('estado-guardado').textContent = 'El navegador no permite guardar: los cambios se perderán al cerrar la página.';
  });

  async function abrir() {
    limpiarHoja();
    const p = abierto();
    if (p) await calificar(p, p.elementos);
  }

  // ---- «Mis programas»: cada programa (mismo segmento, elementos y orden) con sus versiones guardadas de GOE
  const composicion = (p) => JSON.stringify([p.tipo, p.elementos.map((e) => [e.codigo, e.segundaMitad === true])]);
  const textoGoe = (g) => (g > 0 ? `+${g}` : `−${-g}`);

  function filaVersion(p, r) {
    const tr = document.createElement('tr');
    const cambios = p.elementos.map((e, i) => (e.goe ? `${i + 1}. ${e.codigo} ${textoGoe(e.goe)}` : null)).filter(Boolean);
    const acciones = crear('td');
    const caja = crear('div', undefined, 'actions');
    caja.append(
      boton('GOE', `Cambiar los GOE de ${p.nombre}`, async () => {
        if (ocupado) return;
        verVista('calificar');
        listarGuardados(p.id);
        await abrir();
      }),
      boton('Editar', `Editar elementos de ${p.nombre}`, () => editar(p)),
      boton('Renombrar', `Renombrar ${p.nombre}`, () => renombrar(p)),
      boton('Eliminar', `Eliminar ${p.nombre}`, async () => {
        if (ocupado || !confirm(`¿Eliminar «${p.nombre}»? No se puede deshacer.`)) return;
        guardados = guardados.filter((x) => x !== p);
        almacenar(CLAVE_GUARDADOS, guardados);
        await pintarMis();
      }, 'link danger'),
    );
    acciones.append(caja);
    tr.append(crear('td', p.nombre), crear('td', cambios.join(' · ') || 'Todos en 0'),
      crear('td', r ? conSigno(r.totalGoe) : '—'), crear('td', r ? r.puntaje.toFixed(2) : '—', 'puntaje'), acciones);
    return tr;
  }

  function tarjetaPrograma(versiones) {
    const [primero] = versiones;
    const r = primero.resultado;
    const card = crear('section', undefined, 'card programa-guardado');
    const base = r ? ` · valor base ${r.total.toFixed(2)}` : '';
    card.append(
      crear('h2', primero.p.nombre),
      crear('p', `Programa ${primero.p.tipo.toLowerCase()}${base}`, 'muted'),
      crear('p', primero.p.elementos.map((e) => e.codigo).join(' → ')),
    );
    const tabla = crear('table', undefined, 'hoja');
    const cabecera = tabla.createTHead().insertRow();
    for (const t of ['Versión guardada', 'GOE aplicados', 'Total GOE', 'Puntaje', 'Acciones']) {
      const th = crear('th', t);
      th.scope = 'col';
      cabecera.append(th);
    }
    tabla.createTBody().append(...versiones.map((v) => filaVersion(v.p, v.resultado)));
    card.append(tabla);
    return card;
  }

  async function pintarMis() {
    $('mis').replaceChildren();
    $('sin-mis').hidden = guardados.length > 0;
    if (ocupado) return;
    ocupado = true;
    try {
      const grupos = new Map();
      for (const p of guardados) {
        let resultado = null;
        // Un programa que el servidor ya no reconoce se lista igual, sin puntaje, para poder eliminarlo.
        try { resultado = await calcular(p.tipo, p.elementos); } catch (e) { if (e.estado !== 400) throw e; }
        const clave = composicion(p);
        grupos.set(clave, (grupos.get(clave) || []).concat({ p, resultado }));
      }
      $('mis').replaceChildren(...[...grupos.values()].map(tarjetaPrograma));
      aviso('');
    } catch (e) {
      aviso(e.estado === 403 ? 'La página expiró: recárgala. Tus programas están guardados.' : e.message);
    } finally { ocupado = false; }
  }

  // ---- Crear, renombrar y editar programas guardados
  const nombreOcupado = (nombre, tipo, id) =>
    guardados.some((x) => x.id !== id && x.tipo === tipo && x.nombre.toLowerCase() === nombre.toLowerCase());

  async function renombrar(p) {
    if (ocupado) return;
    const nombre = prompt('Nuevo nombre:', p.nombre)?.trim().slice(0, 60);
    if (!nombre || nombre === p.nombre) return;
    if (nombreOcupado(nombre, p.tipo, p.id)) return aviso(`Ya tienes un programa llamado «${nombre}». Elige otro nombre.`);
    p.nombre = nombre;
    const persistido = almacenar(CLAVE_GUARDADOS, guardados);
    await pintarMis();
    if (!persistido) aviso('El navegador no permite guardar: el cambio se perderá al cerrar la página.');
  }

  function marcarEdicion() {
    $('editando').hidden = !edicion;
    $('editando-texto').textContent = edicion ? `Editando «${edicion.original.nombre}».` : '';
    $('guardar').textContent = edicion ? 'Guardar cambios' : 'Guardar y calificar';
    for (const b of document.querySelectorAll('[data-segmento]')) b.disabled = Boolean(edicion); // el segmento no cambia
  }

  async function editar(p) {
    if (ocupado) return;
    const anterior = segmento;
    limpiarCombo();
    edicion = { original: p, elementos: p.elementos };
    marcarSegmento(p.tipo);
    verVista('armar');
    if (await aplicar(copia())) {
      $('nombre').value = p.nombre;
      marcarEdicion();
      return;
    }
    edicion = null;
    marcarSegmento(anterior);
    verVista('mis');
    await pintarMis();
    aviso('No se pudo abrir ese programa para editarlo.');
  }

  /** Sale del modo edición y vuelve a mostrar el borrador. */
  async function terminarEdicion() {
    edicion = null;
    $('nombre').value = '';
    limpiarCombo();
    marcarEdicion();
    await aplicar(copia());
  }

  const hayCambios = () => $('nombre').value.trim() !== edicion.original.nombre ||
    JSON.stringify(copia()) !== JSON.stringify(edicion.original.elementos.map((e) => ({ codigo: e.codigo, segundaMitad: e.segundaMitad === true, goe: e.goe || 0 })));

  async function guardarEdicion(nombre) {
    const { original } = edicion;
    if (nombreOcupado(nombre, original.tipo, original.id)) return aviso(`Ya tienes un programa llamado «${nombre}». Elige otro nombre.`);
    const p = { ...original, nombre, elementos: copia() };
    guardados = guardados.map((x) => (x === original ? p : x));
    const persistido = almacenar(CLAVE_GUARDADOS, guardados);
    await terminarEdicion();
    listarGuardados(p.id);
    verVista('mis');
    await pintarMis();
    if (!persistido) aviso('El navegador no permite guardar: los cambios se perderán al cerrar la página.');
  }

  $('cancelar-edicion').addEventListener('click', async () => {
    if (ocupado) return;
    await terminarEdicion();
    verVista('mis');
    await pintarMis();
  });

  $('nuevo').addEventListener('click', async () => {
    if (ocupado) return;
    if (programas[segmento].length && !confirm('¿Empezar un programa nuevo? Se vaciará lo que tienes en «Armar» (tus guardados no cambian).')) return;
    limpiarCombo();
    verVista('armar');
    $('nombre').value = '';
    await aplicar([]);
  });

  function verVista(vista) {
    for (const v of ['armar', 'calificar', 'mis']) $(`vista-${v}`).hidden = v !== vista;
    for (const b of document.querySelectorAll('[data-vista]')) b.setAttribute('aria-pressed', String(b.dataset.vista === vista));
    aviso('');
  }

  $('guardar').addEventListener('click', async () => {
    const nombre = $('nombre').value.trim();
    if (ocupado) return;
    if (!copia().length) return aviso('Añade al menos un elemento antes de guardar.');
    if (!nombre) { $('nombre').focus(); return aviso('Ponle un nombre al programa para guardarlo.'); }
    if (edicion) return guardarEdicion(nombre);
    const previo = guardados.find((p) => p.tipo === segmento && p.nombre.toLowerCase() === nombre.toLowerCase());
    if (previo && !confirm(`Ya tienes «${previo.nombre}». ¿Reemplazarlo?`)) return;
    // Al reemplazar se conserva el GOE de los elementos que siguen en la misma posición.
    const elementos = copia().map((e, i) => ({ ...e, goe: previo?.elementos[i]?.codigo === e.codigo ? previo.elementos[i].goe : 0 }));
    const p = { id: previo ? previo.id : String(Date.now()), nombre, tipo: segmento, elementos };
    guardados = previo ? guardados.map((x) => (x === previo ? p : x)) : guardados.concat(p);
    const persistido = almacenar(CLAVE_GUARDADOS, guardados);
    listarGuardados(p.id);
    verVista('calificar');
    await abrir();
    if (!persistido) aviso('El navegador no permite guardar: el programa se perderá al cerrar la página.');
  });
  $('guardado').addEventListener('change', abrir);
  $('copiar').addEventListener('click', async () => {
    const p = abierto();
    if (ocupado) return;
    const existe = (n) => guardados.some((x) => x.tipo === p.tipo && x.nombre.toLowerCase() === n.toLowerCase());
    let sugerido = 2;
    while (existe(`${p.nombre} (${sugerido})`)) sugerido++;
    const nombre = prompt('Nombre de la copia:', `${p.nombre} (${sugerido})`)?.trim().slice(0, 60);
    if (!nombre) return;
    if (existe(nombre)) return aviso(`Ya tienes un programa llamado «${nombre}». Elige otro nombre.`);
    const copiaNueva = { id: String(Date.now()), nombre, tipo: p.tipo, elementos: p.elementos.map((e) => ({ ...e })) };
    guardados = guardados.concat(copiaNueva);
    const persistido = almacenar(CLAVE_GUARDADOS, guardados);
    listarGuardados(copiaNueva.id);
    await abrir();
    if (!persistido) aviso('El navegador no permite guardar: la copia se perderá al cerrar la página.');
  });
  $('goe-cero').addEventListener('click', () => { const p = abierto(); calificar(p, p.elementos.map((e) => ({ ...e, goe: 0 }))); });
  $('borrar').addEventListener('click', async () => {
    const p = abierto();
    if (ocupado || !confirm(`¿Eliminar «${p.nombre}»? No se puede deshacer.`)) return;
    guardados = guardados.filter((x) => x !== p);
    almacenar(CLAVE_GUARDADOS, guardados);
    listarGuardados();
    await abrir();
  });
  for (const b of document.querySelectorAll('[data-vista]')) b.addEventListener('click', async () => {
    if (ocupado) return;
    if (edicion && b.dataset.vista !== 'armar') {
      if (hayCambios() && !confirm('Tienes cambios sin guardar. ¿Descartarlos?')) return;
      await terminarEdicion();
    }
    verVista(b.dataset.vista);
    if (b.dataset.vista === 'calificar') { listarGuardados($('guardado').value); await abrir(); }
    if (b.dataset.vista === 'mis') await pintarMis();
  });

  $('categoria').addEventListener('change', () => { if (categoria().id !== 'salto') limpiarCombo(); cambiarCategoria(); });
  $('grupo').addEventListener('change', cambiarGrupo);
  $('combinar').addEventListener('click', () => {
    if (combo.length && saltoElegido().length + combo.length > 5) return aviso('La combinación ya es demasiado larga.');
    combo.push(...saltoElegido());
    $('euler').checked = false;
    pintarCombo();
  });
  $('cancelar').addEventListener('click', limpiarCombo);
  $('agregar').addEventListener('click', async () => {
    const esSalto = categoria().id === 'salto';
    const partes = esSalto ? combo.concat(saltoElegido()) : [$('opcion').value];
    if (esSalto && $('secuencia').checked) {
      if (partes.length < 2 || !partes.slice(1).some((p) => p.endsWith('A')))
        return aviso('En una secuencia de saltos, el segundo o el tercer salto debe ser un Axel.');
      partes.push('Seq');
    }
    if (await aplicar(copia().concat({ codigo: partes.join('+'), segundaMitad: false }))) limpiarCombo();
  });
  $('vaciar').addEventListener('click', () => { if (confirm('¿Quitar todos los elementos de este programa?')) aplicar([]); });
  for (const b of document.querySelectorAll('[data-segmento]')) b.addEventListener('click', () => elegirSegmento(b.dataset.segmento));

  (async function iniciar() {
    try {
      catalogo = await (await fetch('/simulador/catalogo')).json();
      llenar($('categoria'), catalogo, (c) => c.id, (c) => c.nombre);
      cambiarCategoria();
      await elegirSegmento('Corto');
    } catch { aviso('No se pudo cargar el simulador. Recarga la página.'); }
  })();
})();
