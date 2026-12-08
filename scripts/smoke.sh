#!/usr/bin/env bash
# Prueba de humo contra un servidor ya levantado (por defecto http://localhost:3000).
# Uso: BASE=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... ./scripts/smoke.sh
B=${BASE:-http://localhost:3000}; J=$(mktemp)
E=${ADMIN_EMAIL:-admin@bladesinsight.local}; P=${ADMIN_PASSWORD:-Admin12345!}
fail=0
# CSRF: se obtiene cookie + token de la página de login y se envía en cada POST.
H=$(mktemp); curl -s -c $J $B/login -o $H; T=$(grep -o 'name="_csrf" value="[a-f0-9]*"' $H | grep -o '[a-f0-9]\{64\}'); rm -f $H
check() { # descripción, esperado, obtenido
  if [[ "$3" == *"$2"* ]]; then echo "  OK   $1"; else echo "  FAIL $1 (esperado '$2', obtenido '$3')"; fail=1; fi
}
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

check "ruta /admin sin sesión redirige" 302 "$(code $B/admin/patinadoras)"
check "ruta /ADMIN (mayúsculas) sin sesión redirige" 302 "$(code $B/ADMIN/patinadoras)"
check "simulador público" "Simulador de programa" "$(curl -s $B/simulador)"
check "simulador: calcula en servidor (3Lz+3T = 10.1)" '"total":10.1,' "$(curl -s -b $J -H 'Content-Type: application/json' -d "{\"_csrf\":\"$T\",\"tipoPrograma\":\"Corto\",\"elementos\":[{\"codigo\":\"3Lz+3T\",\"valorBase\":99}]}" $B/simulador/calcular)"
check "login correcto" 302 "$(code -b $J -c $J -d "_csrf=$T" -d "email=$E&password=$P" $B/login)"
check "login incorrecto" 401 "$(code -b $J -d "_csrf=$T" -d "email=$E&password=mala" $B/login)"
check "API sin sesión protegida" 401 "$(code $B/admin/api/patinadoras?pais=ECU)"
check "crear temporada" 302 "$(code -b $J -d "_csrf=$T" -d 'nombre=2025/26&fechaInicio=2025-07-01&fechaFin=2026-06-30' $B/admin/temporadas)"
check "temporada inválida (servidor)" "Use el formato" "$(curl -s -b $J -d "_csrf=$T" -d 'nombre=2025/30&fechaInicio=2025-07-01&fechaFin=2026-06-30' $B/admin/temporadas)"
check "código ISU inválido rechazado" "Formato inv" "$(curl -s -b $J -d "_csrf=$T" -d 'nombre=Ana&apellido=Test&pais=ECU&fechaNacimiento=2005-03-01&isuId=12345' $B/admin/patinadoras)"
check "patinadora menor de 15 rechazada" "15 años" "$(curl -s -b $J -d "_csrf=$T" -d 'nombre=Ana&apellido=Test&pais=ECU&fechaNacimiento=2020-03-01&isuId=ISU-999999' $B/admin/patinadoras)"
check "crear patinadora (ISU normalizado)" 302 "$(code -b $J -d "_csrf=$T" -d 'nombre=Ana&apellido=Test&pais=ECU&fechaNacimiento=2005-03-01&isuId=isu-123456&activa=on' $B/admin/patinadoras)"
check "ISU duplicado rechazado" "ya está registrado" "$(curl -s -b $J -d "_csrf=$T" -d 'nombre=Eva&apellido=Dup&pais=ECU&fechaNacimiento=2005-03-01&isuId=ISU-123456' $B/admin/patinadoras)"
check "cascada país→patinadoras" "Test, Ana" "$(curl -s -b $J "$B/admin/api/patinadoras?pais=ECU")"
check "crear programa planeado" 302 "$(code -b $J -d "_csrf=$T" -d 'pais=ECU&patinadoraId=1&temporadaId=1&tipoPrograma=Corto' $B/admin/programas-planeados)"
check "cascada patinadora→programas" "2025/26" "$(curl -s -b $J "$B/admin/api/programas-planeados?patinadoraId=1")"
check "FK de otro país rechazada" "no pertenece al país" "$(curl -s -b $J -d "_csrf=$T" -d 'pais=JPN&patinadoraId=1&temporadaId=1&tipoPrograma=Libre' $B/admin/programas-planeados)"
check "elemento: valorBase del cliente ignorado" 302 "$(code -b $J -d "_csrf=$T" -d 'programaPlaneadoId=1&orden=2&codigo=3Lz%2B3T&valorBase=99' $B/admin/elementos-planeados)"
check "valor base calculado en servidor (10.10)" "10.10" "$(curl -s -b $J $B/admin/elementos-planeados)"
check "código de elemento desconocido" "no reconocido" "$(curl -s -b $J -d "_csrf=$T" -d 'programaPlaneadoId=1&orden=3&codigo=9Z' $B/admin/elementos-planeados)"
check "bonus 2ª mitad solo para saltos" "solo aplica" "$(curl -s -b $J -d "_csrf=$T" -d 'programaPlaneadoId=1&orden=4&codigo=FCSp3&segundaMitad=on' $B/admin/elementos-planeados)"

# --- Resultados históricos ---
check "crear competencia pasada" 302 "$(code -b $J -d "_csrf=$T" -d 'nombre=Mundial 2026&tipo=Mundial&sede=Boston&fechaInicio=2026-03-25&fechaFin=2026-03-29&temporadaId=1' $B/admin/competencias)"
check "resultado: total calculado en servidor (76.30)" "76.30" "$(curl -s -b $J -L -d "_csrf=$T" -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Corto&tes=41,20&pcs=35.10&deducciones=0&total=999' $B/admin/resultados)"
check "resultado duplicado rechazado" "Ya existe un resultado" "$(curl -s -b $J -d "_csrf=$T" -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Corto&tes=40&pcs=30' $B/admin/resultados)"
check "TES fuera de rango rechazado" "no puede superar" "$(curl -s -b $J -d "_csrf=$T" -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Libre&tes=500&pcs=30' $B/admin/resultados)"
check "PCS sobre el tope teórico del corto (39.90) rechazado" "no puede superar 39.9" "$(curl -s -b $J -d "_csrf=$T" -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Corto&tes=40&pcs=45' $B/admin/resultados)"
check "PCS sobre el tope teórico del libre (80.10) rechazado" "no puede superar 80.1" "$(curl -s -b $J -d "_csrf=$T" -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Libre&tes=90&pcs=80.11' $B/admin/resultados)"
check "formulario de resultados muestra el tope de PCS" "39.90" "$(curl -s -b $J $B/admin/resultados/nuevo)"
check "importar CSV (nuevo + actualizado)" "1%20nuevos%2C%201%20actualizados" "$(curl -s -b $J -o /dev/null -w '%{redirect_url}' -d "_csrf=$T" --data-urlencode $'csv=isu,temporada,competencia,segmento,tes,pcs,deducciones\nISU-123456,2025/26,Mundial 2026,Libre,80.5,70.25,1\nisu-123456,2025/26,Mundial 2026,SP,42.00,36.00,' $B/admin/resultados/importar/procesar)"
check "importar CSV todo-o-nada con error" "ISU-000000" "$(curl -s -b $J -d "_csrf=$T" --data-urlencode $'csv=isu,temporada,competencia,segmento,tes,pcs\nISU-123456,2025/26,Mundial 2026,Libre,10,10\nISU-000000,2025/26,Mundial 2026,Libre,10,10' $B/admin/resultados/importar/procesar)"

# --- API de lectura para el motor de estimación ---
check "API resultados sin sesión protegida" 401 "$(code $B/admin/api/resultados?isu=ISU-123456)"
check "API resultados por ISU: resumen Corto" '"totalPromedio":78,' "$(curl -s -b $J "$B/admin/api/resultados?isu=isu-123456")"
check "API resultados: filtro excluye el otro segmento" '"resumen":{"Corto":{"n":1,' "$(curl -s -b $J "$B/admin/api/resultados?patinadoraId=1&tipoPrograma=Corto")"
check "API resultados: sin Libre al filtrar Corto" '"resultados":[{"id":1,' "$(curl -s -b $J "$B/admin/api/resultados?patinadoraId=1&tipoPrograma=Corto")"
check "API resultados sin identificar patinadora" 400 "$(code -b $J $B/admin/api/resultados)"
check "API resultados: segmento inválido" 400 "$(code -b $J "$B/admin/api/resultados?patinadoraId=1&tipoPrograma=X")"
check "API resultados: patinadora inexistente" 404 "$(code -b $J "$B/admin/api/resultados?isu=ISU-000000")"
check "API programa: valor base total (10.10 + 2ª mitad)" '"valorBaseTotal":10.1' "$(curl -s -b $J $B/admin/api/programas-planeados/1)"
check "API programa inexistente" 404 "$(code -b $J $B/admin/api/programas-planeados/999)"

# --- Estimador ---
check "estimación sin sesión protegida" 401 "$(code $B/admin/api/estimacion?programaPlaneadoId=1)"
check "estimación: total ponderado" '"estimacion":{"n":1,"tes":42,"pcs":36,"deducciones":0,"total":78' "$(curl -s -b $J "$B/admin/api/estimacion?programaPlaneadoId=1")"
check "estimación: brecha plan vs histórico (10.1 − 42)" '"planVsHistorico":-31.9' "$(curl -s -b $J "$B/admin/api/estimacion?programaPlaneadoId=1")"
check "estimación sin id" 400 "$(code -b $J $B/admin/api/estimacion)"
check "estimación programa inexistente" 404 "$(code -b $J "$B/admin/api/estimacion?programaPlaneadoId=999")"
check "estimación: solo inscritas" 422 "$(code -b $J "$B/admin/api/estimacion?programaPlaneadoId=1&competenciaId=1")"
check "inscribir en la competencia" 302 "$(code -b $J -d "_csrf=$T" -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1' $B/admin/inscripciones)"
check "estimación inscrita: sin historial previo a la competencia (sin mirar al futuro)" "Sin resultados" "$(curl -s -b $J "$B/admin/api/estimacion?programaPlaneadoId=1&competenciaId=1")"

# --- Catálogo ISU (Communication 2786) y sus reglas ---
E_() { code -b $J -d "_csrf=$T" -d "$1" $B/admin/elementos-planeados; }
E2() { curl -s -b $J -d "_csrf=$T" -d "$1" $B/admin/elementos-planeados; }
check "crear programa libre" 302 "$(code -b $J -d "_csrf=$T" -d 'pais=ECU&patinadoraId=1&temporadaId=1&tipoPrograma=Libre' $B/admin/programas-planeados)"
check "giro FCSp4 aceptado" 302 "$(E_ 'programaPlaneadoId=1&orden=5&codigo=FCSp4')"
check "valor base de FCSp4 según la 2786 (3.80)" "3.80" "$(curl -s -b $J "$B/admin/elementos-planeados?q=FCSp4")"
check "quíntuple no permitido en el programa corto" "programa corto" "$(E2 'programaPlaneadoId=1&orden=6&codigo=5T')"
check "quíntuple individual en el libre aceptado" 302 "$(E_ 'programaPlaneadoId=2&orden=1&codigo=5T')"
check "valor base del quíntuple (14.00)" "14.00" "$(curl -s -b $J "$B/admin/elementos-planeados?q=5T")"
check "quíntuple en combinación rechazado" "salto individual" "$(E2 'programaPlaneadoId=2&orden=2&codigo=5T%2B3T')"
check "marca de ejecución no es un código planeable" "no reconocido" "$(E2 'programaPlaneadoId=2&orden=2&codigo=3Lz%3C')"
check "libre: primer 3Lz" 302 "$(E_ 'programaPlaneadoId=2&orden=2&codigo=3Lz')"
check "libre: repetir 3Lz (2.ª vez)" 302 "$(E_ 'programaPlaneadoId=2&orden=3&codigo=3Lz')"
check "libre: 3Lz una 3.ª vez rechazado" "más de dos veces" "$(E2 'programaPlaneadoId=2&orden=4&codigo=3Lz')"
check "valor base del programa con +REP (14 + 5.90 + 4.72)" '"valorBaseTotal":24.62' "$(curl -s -b $J $B/admin/api/programas-planeados/2)"
check "corto: cuádruple no permitido (Mujeres Senior)" "solo se permiten saltos dobles y triples" "$(E2 'programaPlaneadoId=1&orden=7&codigo=4T')"
check "libre: giro coreográfico ChSp1 aceptado (3.50)" 302 "$(E_ 'programaPlaneadoId=2&orden=4&codigo=ChSp1')"
check "libre: secuencia de saltos 3T+2A+Seq aceptada" 302 "$(E_ 'programaPlaneadoId=2&orden=5&codigo=3T%2B2A%2BSeq')"
check "libre: secuencia sin Axel no es un código válido" "no reconocido" "$(E2 'programaPlaneadoId=2&orden=6&codigo=3T%2B2T%2BSeq')"
check "libre: giro repetido (mismo carácter) rechazado" "distinto carácter" "$(E2 'programaPlaneadoId=2&orden=6&codigo=ChSp1')"
check "API programa: validación indica lo que falta" 'Faltan 2 elemento(s) de salto' "$(curl -s -b $J $B/admin/api/programas-planeados/2)"
check "API programa: validación sin errores" '"errores":[]' "$(curl -s -b $J $B/admin/api/programas-planeados/2)"
check "API programa corto: falta el giro en una posición" 'Falta el giro en una posición' "$(curl -s -b $J $B/admin/api/programas-planeados/1)"
check "API estimación: indica si el plan está completo" '"completo":false' "$(curl -s -b $J "$B/admin/api/estimacion?programaPlaneadoId=1")"
# Bonus ×1.1 de segunda mitad (Rule 353 1.h.iii): corto = último salto; libre = los tres últimos
check "bonus en el corto: último salto marcado aceptado" 302 "$(E_ 'programaPlaneadoId=1&orden=4&codigo=3F&segundaMitad=on')"
check "bonus en el corto: un segundo salto marcado rechazado" "último elemento de salto" "$(E2 'programaPlaneadoId=1&orden=6&codigo=2A&segundaMitad=on')"
check "bonus: el valor base del corto lo incluye (10.10 + 5.30×1.1 = 15.93 + giro 3.80)" '"valorBaseTotal":19.73' "$(curl -s -b $J $B/admin/api/programas-planeados/1)"
check "bonus en el libre: salto marcado aceptado" 302 "$(E_ 'programaPlaneadoId=2&orden=6&codigo=3F&segundaMitad=on')"
check "bonus: un salto sin bonus después de uno con bonus rechazado" "últimos elementos de salto del programa" "$(E2 'programaPlaneadoId=2&orden=7&codigo=3S')"
check "bonus: el valor base del libre lo incluye (14+5.90+4.72+3.50+7.50 + 5.30×1.1)" '"valorBaseTotal":41.45' "$(curl -s -b $J $B/admin/api/programas-planeados/2)"
check "API catálogo cita la 2786" '"comunicacion":2786' "$(curl -s -b $J $B/admin/api/catalogo)"
check "API catálogo: CCoSp4 = 4.2" '"codigo":"CCoSp4","tipo":"Giro","base":4.2' "$(curl -s -b $J $B/admin/api/catalogo)"
check "API valor-base StSq4 = 4.1" '"base":4.1' "$(curl -s -b $J "$B/admin/api/valor-base?codigo=StSq4")"

# --- Paginación y búsqueda (30 patinadoras de relleno + Ana Test = 31) ---
for i in $(seq 10 39); do L2=$(echo $i | tr 0-9 a-j); code -b $J -d "_csrf=$T" -d "nombre=Bulk$L2&apellido=Zeta$L2&pais=JPN&fechaNacimiento=2004-05-01&isuId=ISU-9000$i&activa=on" $B/admin/patinadoras >/dev/null; done
L() { curl -s -b $J "$B/admin/$1"; }
check "paginación: primera página (10 de 31)" "Mostrando 1–10 de 31" "$(L 'patinadoras?size=10')"
check "paginación: segunda página" "Mostrando 11–20 de 31" "$(L 'patinadoras?size=10&page=2')"
check "paginación: última página parcial" "Mostrando 31–31 de 31" "$(L 'patinadoras?size=10&page=4')"
check "paginación: página fuera de rango redirige a la última" 302 "$(code -b $J "$B/admin/patinadoras?size=10&page=99")"
check "paginación: tamaño inválido usa el defecto (25)" "Mostrando 1–25 de 31" "$(L 'patinadoras?size=100000')"
check "paginación: filas por página respetadas" 10 "$(L 'patinadoras?size=10' | grep -c 'Eliminar</button>')"
check "paginación: enlace Siguiente conserva size" 'size&#x3D;10&amp;page&#x3D;2" rel="next"' "$(L 'patinadoras?size=10')"
check "búsqueda por nombre" "Mostrando 1–1 de 1" "$(L 'patinadoras?q=bulkcf')"
check "búsqueda por código ISU" "Zetacf" "$(L 'patinadoras?q=ISU-900025')"
check "búsqueda sin distinguir mayúsculas" "Mostrando 1–1 de 1" "$(L 'patinadoras?q=BULKCF')"
check "búsqueda por varias palabras (AND entre campos)" "Mostrando 1–1 de 1" "$(L 'patinadoras?q=bulkda+zetada')"
check "búsqueda por nombre de país" "de 30" "$(L 'patinadoras?q=jap%C3%B3n')"
check "búsqueda + paginación" "Mostrando 11–20 de 30" "$(L 'patinadoras?q=jap%C3%B3n&size=10&page=2')"
check "búsqueda sin resultados" "Sin resultados para" "$(L 'patinadoras?q=noexiste')"
check "comodín % se busca literal" "Sin resultados para" "$(L 'patinadoras?q=%25')"
check "búsqueda con comilla no rompe (SQL)" "Sin resultados para" "$(L "patinadoras?q=o'%3B+DROP+TABLE+patinadoras--")"
check "búsqueda escapa HTML (XSS)" "&lt;script&gt;" "$(L 'patinadoras?q=%3Cscript%3Ealert(1)%3C/script%3E')"
check "tras las pruebas la tabla sigue íntegra" "de 31" "$(L 'patinadoras')"
check "listado con joins: resultados paginado" "Mostrando 1–2 de 2" "$(L 'resultados?size=10')"
check "listado con joins: buscar por competencia" "Mostrando 1–2 de 2" "$(L 'resultados?q=mundial')"
for r in temporadas competencias inscripciones programas-planeados elementos-planeados; do
  check "listado $r responde" 200 "$(code -b $J "$B/admin/$r?q=x&size=10&page=1")"
done

# --- Seguridad ---
check "POST sin token CSRF rechazado" 403 "$(code -b $J -d 'nombre=2027/28&fechaInicio=2027-07-01&fechaFin=2028-06-30' $B/admin/temporadas)"
check "POST con token CSRF falso rechazado" 403 "$(code -b $J -d '_csrf=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&nombre=2027/28&fechaInicio=2027-07-01&fechaFin=2028-06-30' $B/admin/temporadas)"
check "login sin token CSRF rechazado" 403 "$(code -b $J -d "email=$E&password=$P" $B/login)"
check "cabecera CSP presente" "default-src 'self'" "$(curl -sI $B/login)"
check "cabecera X-Content-Type-Options" "nosniff" "$(curl -sI $B/login)"
check "sin JS en línea (CSP)" "no-inline" "$(curl -s -b $J $B/admin/temporadas | grep -q 'onsubmit=\|onclick=' && echo inline || echo no-inline)"
J2=$(mktemp); cp $J $J2
check "sesión válida antes del logout" 200 "$(code -b $J2 $B/admin/temporadas)"
check "logout" 302 "$(code -b $J -d "_csrf=$T" $B/logout)"
check "token robado tras logout queda revocado" 302 "$(code -b $J2 $B/admin/temporadas)"
check "API con token revocado" 401 "$(code -b $J2 $B/admin/api/patinadoras?pais=ECU)"
# Límite de intentos (IP simulada para no bloquear al usuario real)
for i in 1 2 3 4 5; do code -b $J -H 'X-Forwarded-For: 203.0.113.9' -d "_csrf=$T" -d "email=$E&password=mala" $B/login >/dev/null; done
check "6.º intento bloqueado (429)" 429 "$(code -b $J -H 'X-Forwarded-For: 203.0.113.9' -d "_csrf=$T" -d "email=$E&password=$P" $B/login)"
check "otra IP no se ve afectada" 302 "$(code -b $J -H 'X-Forwarded-For: 203.0.113.10' -d "_csrf=$T" -d "email=$E&password=$P" $B/login)"
rm -f $J2
rm -f $J
exit $fail
