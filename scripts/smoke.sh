#!/usr/bin/env bash
# Prueba de humo contra un servidor ya levantado (por defecto http://localhost:3000).
# Uso: BASE=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... ./scripts/smoke.sh
B=${BASE:-http://localhost:3000}; J=$(mktemp)
E=${ADMIN_EMAIL:-admin@bladesinsight.local}; P=${ADMIN_PASSWORD:-Admin12345!}
fail=0
check() { # descripción, esperado, obtenido
  if [[ "$3" == *"$2"* ]]; then echo "  OK   $1"; else echo "  FAIL $1 (esperado '$2', obtenido '$3')"; fail=1; fi
}
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

check "ruta /admin sin sesión redirige" 302 "$(code $B/admin/patinadoras)"
check "login correcto" 302 "$(code -c $J -d "email=$E&password=$P" $B/login)"
check "login incorrecto" 401 "$(code -d "email=$E&password=mala" $B/login)"
check "API sin sesión protegida" 401 "$(code $B/admin/api/patinadoras?pais=ECU)"
check "crear temporada" 302 "$(code -b $J -d 'nombre=2025/26&fechaInicio=2025-07-01&fechaFin=2026-06-30' $B/admin/temporadas)"
check "temporada inválida (servidor)" "Use el formato" "$(curl -s -b $J -d 'nombre=2025/30&fechaInicio=2025-07-01&fechaFin=2026-06-30' $B/admin/temporadas)"
check "código ISU inválido rechazado" "Formato inv" "$(curl -s -b $J -d 'nombre=Ana&apellido=Test&pais=ECU&fechaNacimiento=2005-03-01&isuId=12345' $B/admin/patinadoras)"
check "patinadora menor de 15 rechazada" "15 años" "$(curl -s -b $J -d 'nombre=Ana&apellido=Test&pais=ECU&fechaNacimiento=2020-03-01&isuId=ISU-999999' $B/admin/patinadoras)"
check "crear patinadora (ISU normalizado)" 302 "$(code -b $J -d 'nombre=Ana&apellido=Test&pais=ECU&fechaNacimiento=2005-03-01&isuId=isu-123456&activa=on' $B/admin/patinadoras)"
check "ISU duplicado rechazado" "ya está registrado" "$(curl -s -b $J -d 'nombre=Eva&apellido=Dup&pais=ECU&fechaNacimiento=2005-03-01&isuId=ISU-123456' $B/admin/patinadoras)"
check "cascada país→patinadoras" "Test, Ana" "$(curl -s -b $J "$B/admin/api/patinadoras?pais=ECU")"
check "crear programa planeado" 302 "$(code -b $J -d 'pais=ECU&patinadoraId=1&temporadaId=1&tipoPrograma=Corto' $B/admin/programas-planeados)"
check "cascada patinadora→programas" "2025/26" "$(curl -s -b $J "$B/admin/api/programas-planeados?patinadoraId=1")"
check "FK de otro país rechazada" "no pertenece al país" "$(curl -s -b $J -d 'pais=JPN&patinadoraId=1&temporadaId=1&tipoPrograma=Libre' $B/admin/programas-planeados)"
check "elemento: valorBase del cliente ignorado" 302 "$(code -b $J -d 'programaPlaneadoId=1&orden=2&codigo=3Lz%2B3T&valorBase=99' $B/admin/elementos-planeados)"
check "valor base calculado en servidor (10.10)" "10.10" "$(curl -s -b $J $B/admin/elementos-planeados)"
check "código de elemento desconocido" "no reconocido" "$(curl -s -b $J -d 'programaPlaneadoId=1&orden=3&codigo=9Z' $B/admin/elementos-planeados)"
check "bonus 2ª mitad solo en libre" "solo aplica" "$(curl -s -b $J -d 'programaPlaneadoId=1&orden=4&codigo=3F&segundaMitad=on' $B/admin/elementos-planeados)"

# --- Resultados históricos ---
check "crear competencia pasada" 302 "$(code -b $J -d 'nombre=Mundial 2026&tipo=Mundial&sede=Boston&fechaInicio=2026-03-25&fechaFin=2026-03-29&temporadaId=1' $B/admin/competencias)"
check "resultado: total calculado en servidor (76.30)" "76.30" "$(curl -s -b $J -L -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Corto&tes=41,20&pcs=35.10&deducciones=0&total=999' $B/admin/resultados)"
check "resultado duplicado rechazado" "Ya existe un resultado" "$(curl -s -b $J -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Corto&tes=40&pcs=30' $B/admin/resultados)"
check "TES fuera de rango rechazado" "no puede superar" "$(curl -s -b $J -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1&tipoPrograma=Libre&tes=500&pcs=30' $B/admin/resultados)"
check "importar CSV (nuevo + actualizado)" "1%20nuevos%2C%201%20actualizados" "$(curl -s -b $J -o /dev/null -w '%{redirect_url}' --data-urlencode $'csv=isu,temporada,competencia,segmento,tes,pcs,deducciones\nISU-123456,2025/26,Mundial 2026,Libre,80.5,70.25,1\nisu-123456,2025/26,Mundial 2026,SP,42.00,36.00,' $B/admin/resultados/importar/procesar)"
check "importar CSV todo-o-nada con error" "ISU-000000" "$(curl -s -b $J --data-urlencode $'csv=isu,temporada,competencia,segmento,tes,pcs\nISU-123456,2025/26,Mundial 2026,Libre,10,10\nISU-000000,2025/26,Mundial 2026,Libre,10,10' $B/admin/resultados/importar/procesar)"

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
check "inscribir en la competencia" 302 "$(code -b $J -d 'temporadaId=1&competenciaId=1&pais=ECU&patinadoraId=1' $B/admin/inscripciones)"
check "estimación inscrita: sin historial previo a la competencia (sin mirar al futuro)" "Sin resultados" "$(curl -s -b $J "$B/admin/api/estimacion?programaPlaneadoId=1&competenciaId=1")"
rm -f $J
exit $fail
