# AMONG WORLD — multijugador online

Aplicación web Node.js con salas de hasta 10 jugadores. Cada jugador tiene nombre y color propios; el servidor coordina la sala y retransmite las posiciones en tiempo real mediante Socket.IO.

## Ejecutar localmente

Necesitas Node.js 20 o superior:

```bash
npm install
npm start
```

Abre <http://localhost:3000> en dos navegadores o dispositivos. Crea una sala en uno, comparte el código y entra desde el otro. El anfitrión puede iniciar cuando haya al menos dos jugadores. En ordenador se controla con WASD o las flechas; en móvil, con el joystick en pantalla.

## Desplegar online en Render

El archivo `render.yaml` configura el servicio web, el comando de inicio y la comprobación de salud. Para publicarlo:

1. Importa este repositorio en Render y crea un **Blueprint** usando `render.yaml` (o crea un Web Service Node manualmente).
2. Render instalará dependencias con `npm install` y ejecutará `npm start`.
3. Espera a que `/health` responda correctamente y abre la URL HTTPS generada.
4. Comparte esa URL y el código de sala con tus jugadores.

El servicio usa el puerto proporcionado por la variable `PORT`. Las salas viven en memoria: si el proceso se reinicia o se despliega, las salas activas se cierran. Para una primera versión usa una sola instancia; escalar a varias requiere un adaptador compartido para Socket.IO y almacenamiento de salas.

## Límites actuales

Esta versión permite crear/unirse a salas y caminar por una arena compartida con personajes individuales. El mapa original, tareas, roles, reuniones y bots no forman parte de esta pantalla multiplayer todavía. La lista de salas públicas aún no está implementada; para jugar se comparte el código de la sala.
