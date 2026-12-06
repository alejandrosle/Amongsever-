# AMONG WORLD — base del servidor online

Este paquete prepara el servidor web y las salas online iniciales para el juego.

## Qué incluye ahora
- Sirve el juego HTML original en `/`.
- Servidor Node.js + Socket.IO.
- Crear salas privadas o públicas con código de 6 caracteres.
- Entrar en salas por código.
- Límite de 10 jugadores por sala.
- Lista de jugadores, anfitrión y estado de sala.
- Canal inicial para sincronizar posiciones.

## Importante
Esta es la primera fase de la conversión. El HTML original todavía contiene lógica local y bots controlados por el propio navegador. El servidor ya tiene la base de salas y comunicación, pero falta conectar los botones y el motor del juego a estos eventos y sincronizar roles, tareas, reuniones, eliminaciones y votaciones. No se debe anunciar todavía como multijugador terminado.

## Cómo probarlo en tu ordenador
Necesitas Node.js 20 o superior:
1. Abre una terminal dentro de esta carpeta.
2. Ejecuta `npm install`.
3. Ejecuta `npm start`.
4. Abre `http://localhost:3000`.

Para que tus amigos entren desde Internet, hay que desplegar esta carpeta en un alojamiento Node.js que admita WebSockets. Después se compartirá la URL pública del alojamiento.

## Siguiente fase
Conectar el lobby del HTML a `room:create`, `room:join`, `room:ready` y `room:start`; después sustituir los bots locales por jugadores remotos y mover la lógica importante al servidor.
