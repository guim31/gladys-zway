# Z-Way

Los dispositivos Z-Wave de su controlador **Z-Way** (Z-Wave.Me: RaZberry, UZB, Z-Station, Wiren Board…)
en Gladys, en local: sus estados, sus órdenes, las pulsaciones de sus mandos, sus escenas de Z-Way.

**Para quienes mantienen su red Z-Wave en Z-Way.** Gladys también controla Z-Wave de forma nativa, con
Z-Wave JS UI: si empieza una red o está dispuesto a migrarla, la integración nativa no necesita Z-Way. Esta
integración lee Z-Way tal como está, sin tocar su red, sus reglas ni sus escenas.

Desarrollada sin el hardware: sus comentarios son bienvenidos. Se ha probado con un servidor Z-Way 5.0.1
real, con los dispositivos virtuales de sus aplicaciones, pero sin controlador Z-Wave: díganos cómo se
comporta con sus dispositivos en [GitHub](https://github.com/guim31/gladys-zway/issues). Sin relación con
Z-Wave.Me.

## Requisitos

- Un servidor Z-Way (versión 3 o posterior) accesible desde Gladys, en su puerto web (8083 por defecto).
- Un usuario de Z-Way que vea los dispositivos que quiere en Gladys (`admin`, o un usuario con esas
  habitaciones), o un token de la interfaz de Z-Way.

## Configuración

- **Dirección de Z-Way**: la dirección IP o el nombre del servidor Z-Way (`192.168.1.20`); puerto 8083 si
  no se indica ninguno. Una dirección completa como `http://192.168.1.20:8083` también sirve.
- **Usuario** y **Contraseña**: los de la interfaz de Z-Way.
- **Token (opcional)**: en lugar del usuario y la contraseña. En la interfaz de Z-Way, abra los ajustes de
  su usuario, sección Tokens, y copie un token (todo el valor `xxx/yyy`). Z-Way lo conserva entonces de
  forma permanente.
- **Intervalo de actualización**: con qué frecuencia se pregunta a Z-Way por los dispositivos que han
  cambiado (5 segundos por defecto). Una lectura solo pide lo que ha cambiado desde la anterior: unos
  cientos de bytes cuando nada se ha movido.
- **Controlar las cerraduras desde Gladys**: desactivado por defecto. Las cerraduras se muestran, pero no
  se abren ni se bloquean desde Gladys, sus escenas o un asistente de voz. Tras activarlo, haga clic en
  **Actualizar** en la cerradura en la pestaña Descubrimiento.
- **Idioma de los nombres de las funciones**: los nombres de las funciones de los nuevos dispositivos y
  los mensajes de la integración.

Abra después la pestaña **Descubrimiento** de la integración y añada los dispositivos que desee.

## Dispositivos

Z-Way divide cada dispositivo Z-Wave en un elemento por función (interruptor, temperatura, batería…): cada
elemento se convierte en un dispositivo de Gladys, con el nombre de Z-Way y su habitación de Z-Way como
indicación en sus parámetros. Los elementos ocultos en Z-Way («ocultos permanentemente») y los tipos que
Gladys no puede mostrar se dejan de lado.

### Interruptores, reguladores, persianas y colores

- Interruptor: **Interruptor** (encendido/apagado). Una sirena: **Sirena**.
- Regulador: **Luz** (encendido/apagado) y **Brillo** (0-100 %).
- Motor de persiana o de estor: **Posición** (0-100 %, 100 = abierta) y **Persiana** (abrir, cerrar,
  parar).
- Controlador de color (RGB): **Luz** y **Color**.

### Sensores

- Sensores binarios, según su sonda de Z-Way: **Apertura** (puerta, ventana), **Movimiento**, **Fuga de
  agua**, **Humo**, **Monóxido de carbono**, **Sabotaje**; cualquier otro sensor binario aparece como
  **Sensor**.
- Sensores multinivel: **Temperatura**, **Humedad**, **Iluminancia**, **Índice UV**, **CO2**, **Presión
  atmosférica**, y los contadores eléctricos **Potencia**, **Energía**, **Tensión**, **Corriente**. Un
  sensor de otro tipo (sísmico, aceleración…) se deja de lado.

### Termostatos, cerraduras y baterías

- Termostato: **Temperatura objetivo**, dentro de los límites que da Z-Way.
- Cerradura: **Cerradura** (bloqueada o no), solo lectura salvo si autoriza su control en la
  configuración.
- Nivel de batería: **Batería** (%).

### Mandos y escenas

- Un mando o un interruptor de pared Z-Wave: **Botón**, que toma la última orden recibida, y el
  disparador de escena de abajo. Z-Way presenta un mando como un elemento por botón («switchControl»,
  creado por su aplicación SwitchControlGenerator) o como un elemento para todo el mando
  («sensorDiscrete», Central Scene).
- Una escena de Z-Way («toggleButton» en Z-Way): **Escena**, un pulsador que la activa.

## Disparador de escena: Botón de Z-Way pulsado

Se activa cuando un mando o un interruptor de pared Z-Wave envía una orden. Filtros: el mando, y la orden
(encendido, apagado, mantener o soltar arriba o abajo para un switchControl; pulsación, mantener, soltar
para un mando Central Scene). Variables: el nombre del dispositivo, la orden, el número del botón
(Central Scene, 0 si no) y el número de pulsaciones (una doble pulsación da 2).

Z-Way solo informa de los cambios: la misma orden dos veces seguidas (encendido y otra vez encendido) se
activa una vez. Activar una escena de Z-Way no cambia nada de lo que Z-Way informa: tampoco activa el
disparador.

## Acción de escena: Activar una escena de Z-Way

Activa una escena de Z-Way por su nombre (sin distinguir mayúsculas ni espacios), aunque no esté añadida a
Gladys. El nombre acepta variables de escena. Gladys muestra en rojo el motivo de un fallo (ninguna escena
con ese nombre, Z-Way inaccesible).

## Widget: Z-Way

Recuentos sobre los dispositivos añadidos a Gladys: dispositivos, dispositivos con fallo (Z-Way los marca
así cuando dejan de responder), baterías bajas (20 % o menos), puertas y ventanas abiertas. Sus ajustes
ocultan los recuentos y añaden hasta cuatro botones que activan escenas de Z-Way (nombres separados por
comas), cada uno con una confirmación.

## Probar la conexión

La acción **Probar la conexión** vuelve a leer Z-Way e indica cuántos dispositivos ha encontrado para
Gladys y cuántas escenas de Z-Way, o por qué ha fallado.

## Solución de problemas

- **Z-Way no responde**: compruebe la dirección y el puerto (8083), y que Gladys llega a esa red.
- **Z-Way ha rechazado el usuario, la contraseña o el token**: compruébelos en la interfaz de Z-Way. Tras
  una contraseña rechazada, la integración espera un minuto antes de volver a intentarlo.
- **Falta un dispositivo**: Z-Way lo oculta a ese usuario, o Gladys no tiene tipo para él. Vuelva a buscar
  en la pestaña Descubrimiento tras un cambio en Z-Way; los dispositivos añadidos o eliminados también se
  encuentran en la siguiente lectura.
- **Un dispositivo aparece inaccesible**: Z-Way marca el dispositivo Z-Wave con fallo (sin respuesta a su
  última petición); vuelve solo cuando el dispositivo responde de nuevo.
- Más detalles en los registros de la integración con `LOG_LEVEL=debug`.

## Límites

- Z-Way no envía nada por sí mismo: la integración lo lee al intervalo elegido, por lo que un cambio
  aparece dentro de ese plazo (una orden de Gladys se vuelve a leer tras unos 1,5 segundos).
- Z-Way solo informa de los cambios, y la integración ve el último estado en cada lectura: la misma orden
  de un mando dos veces seguidas cuenta una vez, y de varias pulsaciones entre dos lecturas solo la última
  activa el disparador. Un intervalo de actualización corto ayuda.
- Una persiana no informa de su movimiento: Gladys recibe su posición, no «abriendo» o «cerrando».
- Los modos de los termostatos de Z-Way, los modos de ahorro de energía, la temperatura de color y otras
  sondas aún no se leen.
- Solo Z-Way en la red local: no se usa el acceso remoto de Z-Wave.Me (find.z-wave.me).
