# BladesInsight · Administración (MVC)

Módulo de administración del proyecto **BladesInsight** (análisis y estimación de puntuaciones del patinaje artístico, categoría individual femenina senior ISU). Este módulo **alimenta el core** aprobado (motor de estimación y análisis de brecha) con los datos maestros que necesita: temporadas, competencias, patinadoras, inscripciones, programas planeados y sus elementos.

> Asignatura ISWZ3101 · Ingeniería Web — Mell Stephania Arguello Falcon

## Stack

| Capa | Tecnología |
|---|---|
| Modelo | NestJS (TypeScript) + TypeORM, SQL Server (local/docker), PostgreSQL (Render) o SQLite (desarrollo) |
| Vista | Handlebars (`views/`) + JS/CSS propios (`public/`) |
| Controlador | Controladores NestJS + guard global de autenticación (JWT en cookie `httpOnly`) |

## Cómo se alimenta el core

| Pantalla admin | Tabla | Qué necesita el core de ella |
|---|---|---|
| Temporadas | `temporadas` | Agrupa competencias y programas planeados |
| Competencias | `competencias` | Eventos próximos sobre los que se estima |
| Patinadoras | `patinadoras` | Quién puede estimarse (código ISU = clave de enlace) |
| Inscripciones | `inscripciones` | El estimador solo opera sobre inscritas |
| Programas planeados | `programas_planeados` | Segmento (corto/libre) planeado por patinadora y temporada |
| Elementos planeados | `elementos_planeados` | Valor base total = dificultad del programa (TES esperado) |
| Resultados históricos | `resultados` | TES/PCS/deducciones reales por segmento: base del estimador y del análisis de brecha. Alta manual o **importación CSV** (todo o nada; el total lo calcula el servidor) |

## Requisito 1 · Validación en back-end de datos sensibles

Ninguna regla depende solo de JavaScript del navegador: los formularios usan `novalidate` y **todo se revalida en el servidor antes de grabar** (`src/admin/*.controller.ts`, `src/common/validators.ts`).

- **Código ISU de la patinadora** (`patinadoras.controller.ts`): es el dato que enlaza los resultados que importa el proceso de carga. Se normaliza (mayúsculas), se valida el formato `ISU-######` y se verifica **unicidad** en base de datos. También se valida la edad mínima senior (15 años al 1 de julio).
- **Valor base y tipo del elemento** (`elementos-planeados.controller.ts`): determinan el TES esperado. El cliente **no puede enviarlos**: el servidor los calcula desde el catálogo ISU (`src/common/catalogos.ts`; p. ej. `3Lz+3T` = 10.10). Un `valorBase=99` enviado a mano se ignora. Además valida orden, máximo de elementos por segmento (7 corto / 12 libre) y que el bonus de segunda mitad aplique solo a saltos del programa libre.
- **Coherencia de claves foráneas**: aunque el dropdown filtre, el servidor comprueba que la competencia pertenezca a la temporada y la patinadora al país elegidos, y rechaza duplicados.
- **Acceso y seguridad** (`src/auth/`):
  - Contraseñas con bcrypt (coste 12) y política de contraseña; comparación a tiempo constante también cuando el correo no existe.
  - **Límite de intentos persistente** (5 por IP / 15 min, en base de datos: sobrevive a reinicios y funciona con varias instancias).
  - **Sesiones revocables**: cada JWT lleva un `jti` registrado en la tabla `sesiones`; *Salir* lo revoca en el servidor, así que un token robado deja de servir.
  - **CSRF** en todo `POST` (cookie aleatoria + token HMAC en cada formulario, incluido el login).
  - **Cabeceras `helmet`** con CSP estricta (`script-src 'self'`, sin JS ni estilos en línea, `frame-ancestors 'none'`).
  - Cookie `httpOnly` + `sameSite=lax` (+ `secure` en producción) y guard global que protege `/admin/**` y la API.

## Requisito 2 · Claves foráneas con dropdowns en cascada

Ninguna FK se ingresa a mano. `public/admin.js` carga cada dropdown hijo desde la API JSON (`/admin/api/*`) al cambiar el padre:

| Formulario | Cascada |
|---|---|
| Competencias | Temporada (dropdown) |
| Inscripciones | Temporada → **Competencia** · País → **Patinadora** |
| Programas planeados | País → **Patinadora** · Temporada (dropdown) |
| Elementos planeados | País → Patinadora → **Programa planeado** (3 niveles) |

Al editar, las cascadas se precargan con la selección guardada.

## Catálogo de valores base ISU

`src/common/isu-sov.ts` implementa la **ISU Communication No. 2786** (*Single & Pair Skating – Scale of Values and Program Components Factors*, válida desde el 1-jul-2026, actualizada el 2-jun-2026; reemplaza a la 2707). Es la única fuente de valores base: el servidor calcula tipo y valor de cada elemento a partir de su código.

- **Saltos** de 1 a 5 rotaciones (el quíntuple vale 14.00; no existe 5A), **combinaciones** (`3Lz+3T`, con `Eu` intermedio = 0), **giros** por tipo y nivel B–4 (con versión `V` de valor reducido al 75 %), **secuencia de pasos** `StSqB–4`, **secuencia coreográfica** `ChSq1` y **giro coreográfico** `ChSp1` (3.50).
- **Reglas del documento:** quíntuples no permitidos en el programa corto y solo individuales en el libre; en el libre solo dos saltos pueden repetirse y de ellos solo uno cuádruple/quíntuple, ninguno más de dos veces; **+REP**: el segundo de dos saltos individuales repetidos vale el 80 % (afecta al `valorBaseTotal`).
- **Marcas de ejecución** (`<`, `<<`, `e`, `!`, `q`): `valorEjecutado()` reproduce la tabla oficial (p. ej. `3Fe<` = 3.18, `5T<<` = 9.50). Aún no se usa en pantallas: hará falta cuando se registren elementos ejecutados con GOE.
- **Factores PCS** (mujeres: corto 1.33, libre 2.67) disponibles en `FACTORES_PCS`.
- `GET /admin/api/catalogo` publica la tabla completa y su fuente para que el core use exactamente los mismos números.
- Una migración (`RecalcularValoresBaseSOV2786`) actualiza los valores base ya guardados en `elementos_planeados`.
- **Verificación:** `test/isu-sov.test.ts` contiene más de 200 valores transcritos del PDF oficial (incluidas todas las marcas y las versiones `V`). Para actualizar el catálogo, edite las tablas, `FUENTE_SOV` y esos tests con la comunicación nueva.
- **Estructura del programa (Mujeres Senior 2026/27)** — `src/common/reglas-programa.ts`, según el *ISU Technical Panel Handbook Single Skating 2026-2027* (15-jul-2026):
  - **Corto (7 elementos):** Axel individual (2A/3A) + triple individual + combinación de dos saltos (doble+triple o dos triples, sin Euler, saltos distintos de los individuales); sin cuádruples/quíntuples ni secuencia de saltos (*sin cuádruples* y *sin `FCCoSp`* en el corto son interpretaciones del handbook, confirmadas por la titular del proyecto); giros: volante, giro en una posición sin cambio de pie (layback/sideways, camel o sit; caída distinta a la del volante) y combinación con un cambio de pie (`CCoSp`); una secuencia de pasos.
  - **Libre (11 elementos):** 6 elementos de salto (uno tipo Axel); hasta dos combinaciones, o una combinación sin Euler + una secuencia de saltos (`3T+2A+Seq`); una unidad de hasta tres saltos y la otra hasta dos; un solo Euler; el mismo tipo de salto hasta 3 veces y cada doble hasta 2; 3 giros de distinto carácter (combinación, volante y coreográfico `ChSp1`); una secuencia de pasos y una coreográfica (`ChSq1`).
  - El formulario rechaza lo que el elemento nuevo **incumple** (no bloquea editar planes antiguos) y `GET /admin/api/programas-planeados/:id` devuelve `validacion` con `errores` y `faltantes`; la estimación indica `plan.completo`.
- **Bonus de segunda mitad (×1.1)** — vigente según las *ISU Sports Rules Single & Pair Skating 2026* (junio 2026), **Rule 353, 1.h.iii** (texto verificado en el PDF oficial): se multiplica el **valor base** (no el GOE) de los saltos iniciados en la segunda mitad (desde la mitad del tiempo requerido, sin contar la tolerancia de ±10 s) y cada valor se redondea a 2 decimales. **Solo cuenta el último elemento de salto en el programa corto y los tres últimos en el libre.** En el plan, la casilla «segunda mitad» solo se admite en saltos, como máximo 1 (corto) o 3 (libre) y siempre en los últimos saltos del programa (sin un salto sin bonus después de uno con bonus). El cálculo del `valorBaseTotal` aplica el mismo tope aunque haya datos antiguos con más marcas. La aplicación no conoce los tiempos de cada elemento: la marca la pone quien planifica.
- **PCS (componentes de programa):** el tope aceptado al registrar resultados es el máximo teórico `3 componentes × 10 × factor` = **39.90 en el corto y 80.10 en el libre** (Mujeres; factores 1.33 y 2.67 de la Communication 2786). Los **3 componentes** los confirmó la titular del proyecto (no constan en los documentos cargados) y el máximo de 10 puntos por componente es el de la escala ISU. El TES conserva cotas propias razonables (80 corto / 140 libre), no oficiales.
- **Fuera de alcance:** el *Technical Panel Handbook* no cubre otras categorías (hombres, junior), que tienen reglas distintas.

## Simulador de programa (público)

`/simulador` permite armar un programa corto o libre de Mujeres Senior sin cuenta: muestra el valor base total, los elementos que faltan y las reglas incumplidas. El programa armado se guarda con un nombre y en el paso «Calificar» se abre en su orden para ponerle a cada elemento un GOE hipotético (−5 a +5) y ver el puntaje técnico por elemento y total (el apartado «Mis programas» lista cada programa con sus versiones de GOE y permite crear, editar, renombrar y eliminar). Para quien no conoce los códigos, muestra el nombre de cada elemento, explica cada aviso, trae un glosario y estima el tiempo ocupado (`src/common/simulador-ayuda.ts`; los segundos por elemento son supuestos propios, no reglas ISU): 10 % del valor base por paso (0.50 en los coreográficos), sobre el salto más difícil en combinaciones (`valorGoe`, verificado contra la tabla oficial en `test/goe-sov.test.ts`). Los cálculos los hace el servidor (`src/common/simulador.ts`, que reutiliza el catálogo y las reglas de abajo); el navegador solo guarda los códigos, el GOE y los programas con nombre. No usa la base de datos.

## Listados: paginación y búsqueda

Todos los listados (`/admin/*`) paginan y filtran **en la base de datos**, no en memoria, así que siguen rápidos con muchos registros (`src/common/paginacion.ts`).

- **Paginación:** `?page=N&size=10|25|50|100` (por defecto 25). Un tamaño o página inválidos se corrigen; una página fuera de rango redirige a la última.
- **Búsqueda:** `?q=texto`. Sin distinguir mayúsculas; varias palabras deben aparecer todas (en cualquier columna: p. ej. `ana test` o `mundial libre`). Busca también en datos relacionados (competencia, temporada, patinadora) y, en patinadoras, por nombre de país. Los comodines `%` y `_` se buscan literalmente y todo va parametrizado.
- El enlace de página conserva la búsqueda y el tamaño.

## API de lectura para el core

Requiere sesión de admin (cookie), igual que el resto de `/admin/api/*`.

| Endpoint | Devuelve |
|---|---|
| `GET /admin/api/resultados?isu=ISU-123456` (o `patinadoraId=`) | Historial de la patinadora: resumen por segmento (`n`, promedios de TES/PCS/deducciones/total, mejor total) y resultados, más recientes primero. Filtros opcionales: `tipoPrograma=Corto\|Libre`, `temporadaId`, `limite` (1-200, def. 50). |
| `GET /admin/api/programas-planeados/:id` | Programa con sus elementos y `valorBaseTotal` (suma de valores base, ×1.1 en saltos de segunda mitad): el TES esperado sin GOE. |
| `GET /admin/api/estimacion?programaPlaneadoId=ID[&competenciaId=ID]` | **Estimador mínimo.** Total, TES, PCS y deducciones esperados del segmento del programa, con rango (± desviación ponderada) y confianza (`baja` <3 resultados, `media` <6, `alta`). Incluye el valor base del plan y `brecha.planVsHistorico` (valor base − TES estimado). |

**Cómo estima:** promedio con decaimiento exponencial (el resultado más reciente pesa 1, el anterior 0.8, …) sobre resultados del *mismo segmento*. Es una línea base estadística y explicable, **no** un modelo predictivo: ignora el GOE por elemento y las diferencias entre competencias. Con `competenciaId` solo opera sobre **inscritas** (422 si no) y usa únicamente resultados **anteriores** a esa competencia, para no mirar al futuro. Sin historial responde 422.

Errores: `400` parámetros inválidos, `404` patinadora o programa inexistente, `401` sin sesión.

## Ejecutar en local

Requiere Node.js 20+.

```bash
npm install
cp .env.example .env     # opcional; sin .env usa valores de desarrollo
npm run dev:sqlite       # SQLite, sin instalar SQL Server
```

Abra http://localhost:3000 · usuario inicial `admin@bladesinsight.local` / `Admin12345!` (solo desarrollo; en producción defina `ADMIN_EMAIL` y `ADMIN_PASSWORD`).

Con **SQL Server** (docker):

```bash
docker compose up --build
```

Pruebas unitarias (validadores, catálogo ISU, CSV) y comprobación de tipos:

```bash
npm test
npm run typecheck
```

CI (GitHub Actions, `.github/workflows/ci.yml`): typecheck, pruebas unitarias, build y smoke test contra un servidor real con SQLite en cada push y PR.

Pruebas de humo (con el servidor levantado):

```bash
./scripts/smoke.sh
```

## Base de datos y migraciones

El esquema lo gestionan **migraciones** de TypeORM (`src/migrations/`), no `synchronize`. Se aplican solas al arrancar (`migrationsRun`), así que un despliegue siempre deja la base al día. La migración inicial es idempotente: una base creada por versiones anteriores (con `synchronize`) conserva sus datos y solo recibe las tablas que le faltaban (`resultados`, `sesiones`, `login_intentos`).

Al cambiar una entidad:

```bash
DB_TYPE=sqlite npm run migration:run                                          # base local al día (archivo data/dev.sqlite)
DB_TYPE=sqlite npm run migration:generate -- src/migrations/NombreDelCambio   # compara entidades vs. base y genera el diff
# 1) mueva/ajuste el archivo generado y agréguelo al final de MIGRATIONS (src/migrations/index.ts)
# 2) revise el SQL: debe funcionar en SQL Server, PostgreSQL y SQLite
npm run migration:show      # estado
npm run migration:revert    # deshace la última
```

La prueba `test/migraciones.test.ts` falla si las entidades y las migraciones difieren (en CI contra SQLite **y** PostgreSQL), de modo que no se puede olvidar una migración. El CI también ejecuta el smoke test contra PostgreSQL. SQL Server no se prueba en CI: la migración usa la API de esquema de TypeORM (no SQL a mano) para mantenerla portable, pero conviene verificarla con `docker compose up` antes de un despliegue ahí.

## Despliegue en Render

`render.yaml` define el servicio web (Docker) y una base PostgreSQL gratuita, con variables de producción ya configuradas (`NODE_ENV`, `DB_TYPE=postgres`, `DATABASE_URL`, `JWT_SECRET` y `ADMIN_PASSWORD` generados). Pasos: Render > New > Blueprint > elegir este repositorio > Apply. La contraseña inicial del admin se consulta en Render > Environment.

Otras plataformas: 
El repositorio incluye `Dockerfile` (compatible con Render, Railway, Azure App Service, Fly.io). Variables obligatorias en producción:

`NODE_ENV=production`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` (y `DB_ENCRYPT=true` en Azure SQL).

URL desplegada: https://bladesinsight-admin.onrender.com
Video explicativo: https://youtu.be/rx0MAnPdwEw

## Estructura

```
src/
  entities/       Modelo (TypeORM)
  common/         CRUD genérico, validadores, catálogos ISU
  auth/           Login, guard global, administrador inicial
  admin/          Controladores MVC por recurso + API de dropdowns
views/            Vistas Handlebars
public/           admin.js (cascadas) y admin.css
scripts/smoke.sh  Pruebas de humo
```

## Notas

- Aún sin auditoría de cambios (quién modificó qué) ni gestión de usuarios (cambio de contraseña, más administradores).
