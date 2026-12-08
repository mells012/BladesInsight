// Ejecuta node con variables de entorno, igual en Windows, macOS y Linux (la forma «VAR=x comando» no sirve en Windows).
// Uso: node scripts/con-env.js VAR=valor [OTRA=valor] <argumentos de node>
const { spawnSync } = require('child_process');

const args = process.argv.slice(2);
while (args.length && /^[A-Z_]+=/.test(args[0])) {
  const [nombre, ...valor] = args.shift().split('=');
  process.env[nombre] = valor.join('=');
}
const { status } = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(status ?? 1);
