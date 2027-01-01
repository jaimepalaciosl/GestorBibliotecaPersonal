# AGENTS.md — Gestor de Biblioteca Personal

## Propósito del proyecto
Aplicación web de gestión de biblioteca personal desarrollada con un doble objetivo:
1. Construir una herramienta útil, limpia y bien estructurada para registrar lecturas, fechas de inicio y fin y objetivos de lectura.
2. Practicar y dominar flujos profesionales de desarrollo asistido por IA mediante OpenCode y agentes especializados.

## Stack tecnológico aprobado
- **Frontend:** React + Vite + TypeScript.
- **UI y Estilos:** Bootstrap 5 (clases utilitarias, grid, cards, modales, badges y barras de progreso). Evitar CSS personalizado innecesario.
- **Datos externos:** API pública de Open Library (`https://openlibrary.org/search.json` y `https://covers.openlibrary.org/...`).
- **Persistencia y backend:** Cloud Firestore para libros y objetivos de lectura; Firebase Authentication obligatoria para aislar los datos de cada usuario. No se usa `localStorage` como almacén de datos.
- **Tests:** Vitest y React Testing Library como dependencias de desarrollo (pedir confirmación antes de instalarlas la primera vez).

## Reglas globales para todos los agentes
1. **Idioma:** Toda comunicación, explicaciones, planes, Issues y comentarios de revisión deben escribirse en **español**. El código (variables, funciones, componentes, tipos, rutas y nombres de ramas) debe escribirse en **inglés** claro y estándar.
2. **Alcance estricto:** No instalar librerías de terceros adicionales ni introducir funcionalidades fuera de la Issue o plan aprobado sin confirmación previa del usuario.
3. **Simplicidad sobre sobreingeniería:** Priorizar código legible, componentes pequeños y responsabilidades claras frente a abstracciones complejas innecesarias.
4. **Resiliencia con Open Library:** Asumir siempre que los datos de la API externa pueden venir incompletos (`undefined`, `null`, arrays vacíos, sin portada o sin número de páginas). Siempre permitir completar o editar los datos manualmente.
5. **Transparencia antes de editar:** Antes de crear o modificar archivos, indicar brevemente qué archivos se tocarán y con qué objetivo.

## Reglas específicas para Firebase
6. **Variables de entorno:** Toda configuración de Firebase debe leerse desde variables de entorno (`import.meta.env.VITE_*`). Los archivos `.env*` con valores reales van en `.gitignore`; se versiona `.env.example` sin valores.
7. **Seguridad y manejo de errores:** Toda lectura o escritura en Firestore y operación de autenticación debe contemplar estados de carga, errores de red o permisos y aislamiento de datos por usuario. El aislamiento se garantiza en `firestore.rules`, no solo en el cliente.
8. **Limpieza de suscripciones:** Cualquier listener en tiempo real (`onSnapshot`) o suscripción de autenticación (`onAuthStateChanged`) debe limpiarse correctamente. Los servicios devuelven `unsubscribe` y no dependen de React; los hooks lo llaman al desmontar o cambiar de usuario.

## Contrato de datos base
Fuente única para todos los agentes. Solo se cambia mediante un plan de `architect` aprobado por el usuario.

```ts
type ReadingStatus = 'to-read' | 'reading' | 'read';

interface BookSearchResult {
  openLibraryKey: string;
  title: string;
  authors: string[];          // [] si no hay autor
  coverId?: number;
  isbn?: string;
  pageCount?: number;
  firstPublishYear?: number;
}

interface Book {
  id: string;
  openLibraryKey?: string;    // ausente en libros añadidos a mano
  title: string;
  authors: string[];
  coverId?: number;
  isbn?: string;
  pageCount?: number;
  firstPublishYear?: number;
  status: ReadingStatus;
  startDate?: string;         // 'YYYY-MM-DD'
  endDate?: string;           // 'YYYY-MM-DD'
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

interface ReadingGoal {
  id: string;                 // '2027' (anual) o '2027-01' (mensual)
  year: number;
  month?: number;             // 1-12; ausente = objetivo anual
  targetBooks: number;
}
```

**Rutas en Firestore:** `users/{userId}/books/{bookId}` y `users/{userId}/goals/{goalId}`. No guardar campos con valor `undefined` (Firestore los rechaza por defecto): omitirlos o borrarlos con `deleteField()`.

## Reglas de negocio
- Las fechas se manejan como cadenas `YYYY-MM-DD`, sin conversiones UTC que puedan cambiar el día.
- Días de lectura: diferencia entre `endDate` y `startDate` **+ 1** (mismo día = 1). Sin alguna de las dos fechas no se muestra.
- `endDate` no puede ser anterior a `startDate`.
- Un libro `read` puede no tener fechas. Solo cuenta para objetivos si tiene `status: 'read'` y `endDate` dentro del periodo.
- Al pasar de `read` a `reading` se elimina `endDate` (avisando al usuario) y se conserva `startDate`.
- Objetivo `0` o inexistente: mostrar "sin objetivo", sin dividir entre cero. Por encima del 100 %: mostrar la cifra real y limitar la barra al 100 %.
- Duplicado: mismo `openLibraryKey` o mismo `isbn`. Si no se pueden comparar por ninguno de los dos (faltan en alguno de los libros), se compara título + primer autor, ignorando mayúsculas, tildes y espacios sobrantes (sin autor, solo el título). Siempre se avisa antes de guardar, sin bloquear.

## Flujo de trabajo con GitHub Issues y ramas
El agente principal coordina el flujo e invoca a cada subagente.

1. **Entrada por `issue-manager`:** Analiza el prompt y crea una Issue acotada o varias pequeñas.
2. **Rama dedicada:** `issue-<numero>-<descripcion-corta-en-kebab-case>` creada desde `dev`, solo para la Issue que se vaya a trabajar. Nunca trabajar directamente sobre `main`.
3. **Planificación (`architect`):** Plan técnico, archivos afectados y criterios de aceptación.
4. **Implementación (`ui-builder` / `api-integrator`):** Solo lo definido para esa Issue.
5. **Auditoría (`reviewer`):** Debe terminar en `ESTADO: APROBADO PARA QA`. Si pide cambios, se vuelve al paso 4.
6. **Pruebas (`qa-tester`):** Si falla algo, se vuelve al paso 4.
7. **Integración (`issue-manager`):** Con la confirmación del usuario, commit, push, PR hacia `dev`, merge y cierre explícito con `gh issue close <numero>`. `Closes #<numero>` no cierra Issues al fusionar en `dev` si `dev` no es la rama por defecto del repositorio.
