# ALMCENMNO

Esta carpeta existe solo como referencia interna del proyecto.

En Netlify, los archivos subidos no se pueden guardar de forma persistente escribiendo dentro de esta carpeta del repositorio durante la ejecucion de una Function.

La app usa `Netlify Blobs` para guardar los archivos y la metadata con el prefijo interno `ALMCENMNO/`, que cumple la funcion de carpeta secreta no visible en la interfaz.

Si ejecutas una version local tradicional con Node.js, ahi si se puede usar una carpeta fisica real para guardar archivos.
