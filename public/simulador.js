// Simulador de programa. El navegador solo guarda códigos, marcas y GOE: los valores y las reglas los calcula el servidor.
(function () {
  const $ = (id) => document.getElementById(id);
  const CLAVE = 'bladesinsight.simulador';
  const csrf = document.body.dataset.csrf;
  let catalogo = [];
  let segmento = 'Corto';
  let programas = { Corto: [], Libre: [] };
  let combo = [];       // saltos ya elegidos de la combinación en curso
  let ocupado = false;  // una petición a la vez, para no mezclar respuestas
  let rechazado = false; // el servidor dijo que la última lista no es válida (400)

  try {
    const g = JSON.parse(localStorage.getItem(CLAVE));
    if (g && Array.isArray(g.Corto) && Array.isArray(g.Libre)) programas = { Corto: g.Corto, Libre: g.Libre };
  } catch { /* almacenamiento no disponible o dañado: se empieza en blanco */ }

  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(programas)); } catch { /* opcional */ } };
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
  async function calcular(elementos) {
    const res = await fetch('/simulador/calcular', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ _csrf: csrf, tipoPrograma: segmento, elementos }),
    });
    const datos = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(datos.message || 'No se pudo calcular el programa.'), { estado: res.status });
    // Un servidor sin reiniciar tras actualizar el código responde sin los campos que esta pantalla necesita.
    if (typeof datos.puntaje !== 'number')
      throw new Error('El servidor tiene una versión anterior: reinícialo y recarga la página. Tu programa está guardado.');
    return datos;
  }

  /** Cambia el programa solo si el servidor lo acepta. */
  async function aplicar(elementos) {
    if (ocupado) return false;
    ocupado = true;
    rechazado = false;
    try {
      const r = await calcular(elementos);
      programas[segmento] = elementos;
      guardar();
      pintar(r);
      aviso('');
      return true;
    } catch (e) {
      rechazado = e.estado === 400;
      aviso(e.estado === 403 ? 'La página expiró: recárgala. Tu programa está guardado.' : e.message);
      return false;
    } finally { ocupado = false; }
  }

  const copia = () => programas[segmento].map((e) => ({ ...e }));

  function boton(texto, etiqueta, accion, clase) {
    const b = crear('button', texto, clase || 'link');
    b.type = 'button';
    b.setAttribute('aria-label', etiqueta);
    b.addEventListener('click', accion);
    return b;
  }

  /** Control de GOE hipotético de un elemento (−5 a +5). */
  function selectorGoe(el, i) {
    const label = crear('label', 'GOE ', 'check');
    const s = document.createElement('select');
    for (let g = 5; g >= -5; g--) {
      const o = crear('option', g > 0 ? `+${g}` : String(g).replace('-', '−'));
      o.value = g;
      o.selected = g === el.goe;
      s.append(o);
    }
    s.id = `goe-${i}`;
    s.setAttribute('aria-label', `GOE de ${el.codigo}`);
    s.addEventListener('change', async () => {
      const n = copia();
      n[i].goe = Number(s.value);
      if (!(await aplicar(n))) s.value = el.goe;
      else $(`goe-${i}`).focus(); // la lista se vuelve a pintar: se conserva el foco para usar el teclado
    });
    label.append(s);
    return label;
  }

  function pintar(r) {
    $('total').textContent = r.total.toFixed(2);
    $('total-goe').textContent = conSigno(r.totalGoe);
    $('puntaje').textContent = r.puntaje.toFixed(2);
    $('usados').textContent = r.elementos.length;
    $('max').textContent = r.max;
    $('vacio').hidden = r.elementos.length > 0;
    $('vaciar').hidden = r.elementos.length === 0;
    $('completo').hidden = !r.completo;
    for (const id of ['errores', 'faltantes']) {
      $(id).hidden = !r[id].length;
      $(id).querySelector('ul').replaceChildren(...r[id].map((m) => crear('li', m)));
    }

    $('programa').replaceChildren(...r.elementos.map((el, i) => {
      const li = document.createElement('li');
      const extra = crear('div', undefined, 'extra');
      const marcas = crear('div', undefined, 'row');
      marcas.append(selectorGoe(el, i));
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
      const valor = crear('span', el.puntaje.toFixed(2), 'valor');
      if (el.goe) valor.prepend(crear('small', `${el.valor.toFixed(2)} ${conSigno(el.puntosGoe)} = `, 'muted'));
      li.append(crear('strong', el.codigo), valor, extra);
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
