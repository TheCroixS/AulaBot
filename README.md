# Bot de Noticias para Discord

Este proyecto implementa un bot de Discord capaz de consumir fuentes de noticias sobre investigación, tecnología y otros temas relevantes, clasificar cada elemento mediante reglas de palabras clave y publicar automáticamente en canales temáticos dentro de un servidor de Discord. Además permite que los usuarios se suscriban a roles de temas para ser mencionados únicamente en las actualizaciones que les interesan.

## Requisitos

- **Node.js** v18 o superior (se probó con Node 22).  
- Una aplicación de **Discord** con su token y permisos adecuados.  
- Opcional: acceso a internet desde el host donde se ejecute el bot, ya que realiza peticiones HTTP a diversas APIs y feeds RSS.

## Instalación

1. Clona este repositorio o copia los archivos en tu entorno.  
2. Renombra el archivo `.env.example` a `.env` y completa las variables:

   ```env
   DISCORD_TOKEN=<tu_token_de_bot>
   GUILD_ID=<id_del_servidor>
   TZ=America/Santiago
   ```

   Puedes dejar `GUILD_ID` vacío si el bot solo está en un servidor, ya que tomará el primero en caché al iniciar.

3. Instala dependencias ejecutando:

   ```bash
   npm install
   ```

4. Inicia el bot con:

   ```bash
   npm start
   ```

   En el primer arranque, el bot creará los roles y canales definidos en `taxonomy.yaml` y registrará los comandos slash.

## Configuración

### Taxonomía

El archivo `taxonomy.yaml` define las categorías, canales, roles de ping y palabras clave para clasificar el contenido. Cada categoría tiene:

- `channel`: nombre del canal donde se publicarán las noticias de esa categoría.
- `ping_roles`: lista de roles que serán mencionados al publicar.
- `keywords.include`: palabras o frases que, si aparecen en el título o resumen, incrementan la confianza de asignación a esa categoría.
- `keywords.exclude`: palabras o frases que restan confianza.

Las reglas de ruteo (`routing`) establecen los umbrales de confianza para decidir si un item se publica en una o varias categorías. También define un canal de `fallback` para aquellos items que no cumplen los umbrales.

### Feeds

El archivo `feeds.yaml` lista las fuentes que el bot va a consultar. Cada entrada puede ser de tipo `rss`, `arxiv`, `crossref`, `pubmed`, `semantic` o `github`. Puedes añadir o quitar fuentes editando este archivo sin modificar el código. Los intervalos de ejecución y la cantidad máxima de items se controlan desde este archivo.

## Comandos Slash

Una vez desplegado, el bot expone varios comandos slash:

- `/suscribir tema:<rol>`: Otorga el rol indicado al usuario que lo ejecuta. Usa los nombres de roles definidos en `taxonomy.yaml`.
- `/desuscribir tema:<rol>`: Elimina el rol indicado del usuario.
- `/forzar-actualizacion fuente:<nombre|todas>`: *Pendiente de implementación*. Se usará para forzar la obtención de datos de una fuente inmediatamente.
- `/estado`: Muestra información básica sobre la última ejecución del bot. Actualmente es un placeholder.
- `/test-clasificar titulo:<texto> resumen:<texto>`: Ejecuta el algoritmo de clasificación con el título y resumen dados y muestra en qué canales se publicaría y con qué confianza. Reservado para administradores.

## Consideraciones

- Algunas fuentes como **PubMed** y **Semantic Scholar** están implementadas como *stubs* y no recuperan datos reales. Puedes extender los módulos correspondientes en `src/sources/` para integrarlas completamente.
- El bot requiere permisos para crear canales, roles y gestionar roles de los miembros. Asegúrate de invitarlo con los permisos adecuados.
- Este proyecto crea y utiliza una base de datos SQLite en la carpeta `data/` para evitar publicar duplicados.

## Despliegue

Puedes ejecutar el bot en tu máquina local o en un servicio como Replit, Railway, Heroku o un VPS. Asegúrate de mantener en secreto el token de Discord y de proporcionar acceso a internet para que pueda acceder a las fuentes.

Para desplegar en un servicio en la nube, recuerda configurar las variables de entorno y asegurarte de que el repositorio incluya todos los archivos necesarios.