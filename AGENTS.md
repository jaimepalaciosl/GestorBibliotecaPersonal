# AGENTS.md — Gestor de Biblioteca Personal

## Propósito del proyecto
Aplicación web de gestión de biblioteca personal desarrollada con un doble objetivo:
1. Construir una herramienta útil, limpia y bien estructurada para registrar lecturas, fechas de inicio y fin y objetivos de lectura.
2. Practicar y dominar flujos profesionales de desarrollo asistido por IA mediante OpenCode y agentes especializados.

## Stack tecnológico aprobado
- **Frontend:** React + Vite (preferiblemente TypeScript).
- **UI y Estilos:** Bootstrap 5 (clases utilitarias, grid, cards, modales, badges y barras de progreso). Evitar CSS personalizado innecesario.
- **Datos externos:** API pública de Open Library (`https://openlibrary.org/search.json` y `https://covers.openlibrary.org/...`).
- **Persistencia y backend:** Firebase (Cloud Firestore para almacenar libros y objetivos de lectura; Firebase Authentication para gestión de usuarios cuando corresponda).

## Reglas globales para todos los agentes
1. **Idioma:** Toda comunicación, explicaciones, planes, Issues y comentarios de revisión deben escribirse en **español**. El código (variables, funciones, componentes, tipos, rutas y nombres de ramas) debe escribirse en **inglés** claro y estándar.
2. **Alcance estricto:** No instalar librerías de terceros adicionales ni introducir funcionalidades fuera de la Issue o plan aprobado sin confirmación previa del usuario.
3. **Simplicidad sobre sobreingeniería:** Priorizar código legible, componentes pequeños y responsabilidades claras frente a abstracciones complejas innecesarias.
4. **Resiliencia con Open Library:** Asumir siempre que los datos de la API externa pueden venir incompletos (`undefined`, `null`, arrays vacíos, sin portada o sin número de páginas). Siempre permitir completar o editar los datos manualmente.
5. **Transparencia antes de editar:** Antes de crear o modificar archivos, indicar brevemente qué archivos se tocarán y con qué objetivo.

## Reglas específicas para Firebase
6. **Variables de entorno:** Toda configuración de Firebase debe leerse desde variables de entorno (`import.meta.env.VITE_*`), nunca hardcodeada en el código fuente ni subida al repositorio.
7. **Seguridad y manejo de errores:** Toda lectura o escritura en Firestore y operación de autenticación debe contemplar estados de carga, errores de red o permisos y aislamiento de datos por usuario (`userId`).
8. **Limpieza de suscripciones:** Cualquier listener en tiempo real (`onSnapshot`) o suscripción de autenticación (`onAuthStateChanged`) debe limpiarse correctamente al desmontar el componente.

## Flujo de trabajo con GitHub Issues y ramas
1. **Entrada por `issue-manager`:** Todo cambio o nueva funcionalidad comienza en `issue-manager`, que analiza el prompt y decide si se crea una única Issue acotada o se divide en varias Issues pequeñas e independientes.
2. **Rama dedicada por Issue:** Cada Issue se desarrolla en su propia rama creada a partir de `dev` siguiendo el formato `issue-<numero>-<descripcion-corta-en-kebab-case>` (ejemplo: `issue-4-firestore-books-service`). Nunca trabajar directamente sobre `main` ni mezclar varias Issues en la misma rama.
3. **Planificación previa (`architect`):** Antes de escribir código para una Issue concreta, `architect` define el plan técnico, los archivos afectados y los criterios de aceptación.
4. **Implementación (`ui-builder` / `api-integrator`):** Se codifica únicamente lo definido para esa Issue dentro de su rama, manteniendo separada la capa de interfaz (React + Bootstrap) de la lógica de datos (Firebase y Open Library).
5. **Auditoría y pruebas (`reviewer` / `qa-tester`):** Antes de dar la Issue por válida, se revisa la calidad del código y se comprueban los casos límite y criterios de aceptación.
6. **Integración en `dev` y cierre automático:** Al incorporar la rama de la Issue en `dev`, la Issue debe cerrarse automáticamente (mediante `Closes #<numero>` en el PR o commit de fusión, o cerrándola tras confirmar el merge en `dev`).