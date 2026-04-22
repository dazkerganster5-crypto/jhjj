# Calamacenamiento Netlify

Version adaptada para Netlify.

## Que cambia respecto a la version local

- La interfaz sigue siendo una pagina estatica.
- La API vive en `netlify/functions/api.js`.
- Los archivos y la metadata se guardan en Netlify Blobs, no en una carpeta local.
- La carpeta secreta `ALMCENMNO` pasa a ser un namespace interno de almacenamiento no visible en la web.
- Tambien existe una carpeta `ALMCENMNO/` dentro del proyecto solo como referencia, pero en produccion Netlify no guarda ahi de forma persistente.

## Estructura

- `public/`: interfaz web
- `netlify/functions/`: backend serverless
- `netlify.toml`: configuracion de publish y funciones

## Desarrollo local

1. Instala dependencias:
   `npm install`
2. Inicia el entorno Netlify:
   `npm run dev`

## Despliegue correcto en Netlify

Esta app no debe desplegarse arrastrando solo `public/`, porque asi no se incluyen las Functions.

Segun la documentacion oficial de Netlify:

- El despliegue de Functions se hace con Git, Netlify CLI o API.
- El metodo de drag and drop se enfoca en la carpeta de salida estatica del sitio.

### Opcion recomendada: Git + Netlify

1. Sube esta carpeta a un repositorio de GitHub.
2. En Netlify, usa `Add new project` y conecta ese repositorio.
3. Verifica estos valores:
   - Base directory: vacio o la raiz de este proyecto
   - Build command: `npm install`
   - Publish directory: `public`
   - Functions directory: `netlify/functions`
4. Despliega.

### Opcion recomendada: Netlify CLI

1. Instala dependencias:
   `npm install`
2. Inicia sesion:
   `npx netlify login`
3. Vincula o crea el sitio:
   `npx netlify init`
4. Despliega a borrador:
   `npm run deploy`
5. Despliega a produccion:
   `npm run deploy:prod`

### Prueba despues del deploy

1. Abre `https://TU-SITIO.netlify.app/.netlify/functions/api`
2. Abre `https://TU-SITIO.netlify.app/api/items`

Si la Function esta desplegada, al menos una de esas rutas debe responder JSON.

## Nota importante

- La app mantiene un limite logico total de `50 GB`.
- Netlify Blobs tiene un limite de `5 GB` por archivo individual, por lo que la app rechaza archivos mayores a ese tamano.
