# Andamio — Arquitectura de software

Andamio organiza el trabajo comercial de profesionales de servicios en una SPA de Angular y una API REST de Express. Los negocios comparten un esquema MySQL. La API identifica el negocio autenticado y coordina las operaciones que deben confirmarse juntas.

[Descripción del producto](README.md) · [Evolución prevista](ROADMAP.md)

## Componentes y dependencias

```mermaid
flowchart LR
    UI[Angular SPA] -->|HTTP y JSON| R[Rutas Express]
    R -->|Operaciones protegidas| J[Verificación JWT]
    J --> C[Controladores]
    R -->|Registro y acceso| A[Controlador de autenticación]
    C --> S[Servicios de negocio]
    S --> M[Modelos]
    A --> M
    M -->|mysql2| D[(MySQL InnoDB)]
    A --> G[Google Identity]
    A --> E[Servicio de correo]
    E --> B[API de Brevo]
    UI --> L[Google Maps]
    UI --> P[PDF en el navegador]
```

Versiones resueltas en los archivos de bloqueo del [cliente](andamio-client/package-lock.json) y del [servidor](andamio-server/package-lock.json).

| Capa | Tecnologías |
|---|---|
| Interfaz | Angular 17.3.12, TypeScript 5.4.5, RxJS 7.8.2 y Lucide Angular 1.0.0 |
| Documentos | jsPDF 4.2.1 y jspdf-autotable 5.0.8 |
| API | Node.js, Express 5.2.1, dotenv 17.4.2 y mysql2 3.22.3 |
| Autenticación | jsonwebtoken 9.0.3, bcryptjs 3.0.3 y google-auth-library 10.9.0 |

El [cliente](andamio-client/src/app/) organiza funcionalidades en `features/`, modelos y servicios HTTP en `core/`, elementos reutilizables en `shared/` y autenticación HTTP en `interceptors/`. Usa componentes standalone, Angular Router, formularios reactivos y CSS responsive.

[app.js](andamio-server/app.js) monta las rutas bajo `/api`. El [backend](andamio-server/src/) separa `routes/`, `middleware/`, `controllers/`, `services/`, `models/` y `config/`. En cotizaciones y proyectos los servicios delimitan las transacciones y pasan la conexión a los modelos. El controlador de autenticación utiliza directamente el modelo de usuarios y el servicio de correo.

## Autenticación y aislamiento

- El registro por correo almacena un hash bcrypt y envía un enlace mediante Brevo. La pantalla `/verify-email` recibe el token como parámetro de consulta. La API comprueba su vigencia. El acceso con contraseña requiere correo verificado.
- El acceso con Google valida el token de identidad y el correo verificado. La API emite su propio JWT para las solicitudes posteriores.
- El interceptor adjunta el JWT. En las rutas protegidas, el middleware verifica la firma y establece el contexto de usuario. La API utiliza `req.user.tenantId` para limitar las búsquedas y escrituras. El aislamiento de los datos privados depende de estas comprobaciones del servidor.
- Los domicilios se relacionan con el negocio mediante el cliente y las partidas mediante la cotización. El servicio de detalle valida la cotización del tenant antes de recuperar sus partidas.

## Modelo de datos

El diagrama representa las claves foráneas del [esquema de referencia](database/andamio_schema.sql). Las relaciones opcionales reflejan columnas que permiten valores nulos.

```mermaid
erDiagram
    TENANTS o|--o{ USERS : agrupa
    TENANTS o|--o{ CUSTOMERS : administra
    TENANTS ||--o{ EVALUATIONS : registra
    CUSTOMERS ||--o{ CUSTOMER_ADDRESSES : tiene
    CUSTOMERS ||--o{ EVALUATIONS : solicita
    CUSTOMER_ADDRESSES o|--o{ EVALUATIONS : localiza
    CUSTOMERS ||--o{ QUOTES : recibe
    EVALUATIONS o|--o{ QUOTES : origina
    QUOTES o|--o{ QUOTES : raiz_de
    QUOTES ||--o{ QUOTE_ITEMS : contiene
    QUOTES ||--o| PROJECTS : vincula
    CUSTOMERS ||--o{ PROJECTS : contrata
```

`quotes.tenant_id` y `projects.tenant_id` son obligatorios en este esquema. Sus relaciones con `tenants` se comprueban en la aplicación y carecen de una clave foránea directa en el archivo de referencia. La restricción `UNIQUE (quote_id)` de `projects` impide que dos proyectos apunten a una misma fila de cotización. La unicidad por familia depende de la coordinación transaccional del servicio.

**Límite de instalación.** Tanto el esquema de referencia como [el esquema inicial de Aiven](database/aiven_initial_schema.sql) incluyen las columnas de condiciones particulares y anticipo. Ninguno incluye `users.email_verified`, `users.verification_token` ni `users.verification_expires`, requeridas por el modelo de autenticación. Las migraciones incluidas cubren las cotizaciones. Una instalación desde estos archivos requiere resolver la diferencia para validar el registro de cuentas.

### Fechas de proyectos

La API devuelve `start_date` y `estimated_end_date` como `YYYY-MM-DD` o `null`. El resumen del tablero aplica el mismo contrato a `project_start_date`. Estas fechas representan días de calendario sin hora ni zona horaria.

Las consultas de lectura de proyectos y del resumen del tablero usan `dateStrings: ['DATE']` de mysql2 para evitar la conversión a medianoche local y la posterior serialización en UTC. El pool conserva su configuración y los campos `DATETIME` y `TIMESTAMP`, como `created_at`, mantienen su tratamiento habitual.

### Citas de evaluación en el tablero

Una cita combina día y hora locales. En `GET /api/board/summary`, la consulta aplica `DATE_FORMAT(e.scheduled_date, '%Y-%m-%dT%H:%i:%s')` al `DATETIME` de la evaluación. Así, `eval_date` llega como `YYYY-MM-DDTHH:mm:ss` sin zona ni desplazamiento. Las cotizaciones directas devuelven `null`. Si falta el horario, la tarjeta de evaluación muestra «Sin horario definido».

La tarjeta conserva la hora agendada sin convertirla a UTC. Los timestamps de auditoría representan instantes. En este resumen, `created_at` corresponde a la cotización y nunca sustituye la cita. El cambio se limita al resumen y conserva los criterios de estado y orden del tablero.

## Cotizaciones y versiones

Una cotización puede partir de un cliente o de una evaluación. [quoteService.js](andamio-server/src/services/quoteService.js) guarda cabecera y partidas en una conexión transaccional. Para asignar un folio bloquea la fila del tenant antes de consultar el máximo del negocio.

| Operación | Efecto persistente |
|---|---|
| Editar un borrador vigente | Actualiza la fila, sustituye sus partidas e incrementa `version_number`. |
| Editar una versión enviada, aceptada o rechazada | Inserta un borrador con el mismo folio. La versión anterior pierde vigencia y conserva su estado comercial y sus partidas. |
| Editar una versión que dejó de estar vigente | La lectura con `FOR UPDATE` detecta la revisión concurrente y devuelve HTTP 409. |
| Aceptar una revisión | El proyecto cambia de vínculo. Las aceptaciones anteriores permanecen en el historial. |

La raíz tiene `root_quote_id` nulo. Todas sus revisiones apuntan directamente a ella. `is_current` identifica la propuesta vigente. El proyecto obtiene el importe contratado de la versión enlazada por `projects.quote_id`, que puede ser anterior a la vigente. El contador de versión puede superar el número de filas históricas.

El formulario utiliza el `quoteId` devuelto por la edición. En `/quotes/preview/:id`, los cambios de ruta cancelan lecturas obsoletas. La vista consulta detalle e historial y recalcula subtotales, descuento, anticipo y saldo. El historial distingue la versión en pantalla de la vigente. Las versiones históricas admiten consulta y descarga, con retorno directo a la vigente.

El anticipo se guarda por versión como porcentaje entero entre 0 y 100, con 50 por defecto. Las condiciones particulares admiten hasta 5.000 puntos de código Unicode. Omitir el campo al editar conserva el valor anterior. Enviar un valor nulo o texto en blanco lo borra. El PDF se regenera con los datos comerciales guardados y la información actual de contacto, marca y condiciones generales. No hay una copia inmutable completa.

## Aceptación transaccional

El tablero y la vista previa comparten [QuoteAcceptanceService](andamio-client/src/app/core/services/quote-acceptance.service.ts). Las dos rutas de proyectos delegan en [projectService.js](andamio-server/src/services/projectService.js).

```mermaid
flowchart TD
    A[Tablero o vista previa] --> B[Solicitar aceptación]
    B --> L[Iniciar transacción y bloquear filas]
    L --> V{Versión vigente y admisible}
    V -->|No| X[Revertir y devolver error]
    V -->|Sí| F{Proyectos en la familia}
    F -->|Varios| X
    F -->|Ninguno| D{Datos del formulario}
    D -->|Sin formulario| N[Finalizar sin escrituras y pedir datos]
    N -->|Guardar formulario| L
    N -->|Cancelar| K[Conservar estado anterior]
    D -->|Válidos| C[Crear proyecto]
    F -->|Uno| I{Ya aceptada y vinculada}
    I -->|Sí| R[Finalizar sin cambios]
    I -->|No| U[Actualizar vínculo si corresponde]
    C --> S[Aceptar la versión seleccionada]
    U --> S
    S --> T[Confirmar transacción]
```

| Ruta bajo `/api` | Contrato |
|---|---|
| `GET /quotes/:id` y `GET /quotes/:id/history` | Detalle de la versión y resumen de la familia dentro del tenant. |
| `PUT /quotes/:id` | Devuelve `quoteId` y `versioned` en la raíz de la respuesta. |
| `PATCH /quotes/:id/status` | Cambios ordinarios. Bloquea la fila y rechaza aceptar, alterar una aceptación o modificar una versión histórica. |
| `POST /projects/accept-quote/:quoteId` | Solicita datos con `requiresProjectData` si todavía falta el proyecto, o resuelve la vinculación existente. |
| `POST /projects/from-quote/:quoteId` | Repite la comprobación dentro de una nueva transacción al enviar el formulario. |
| `GET /board/summary` y `GET /activity/recent` | Resumen del tablero y actividad reciente. |

El servicio bloquea el tenant, la versión elegida, la raíz si es distinta y las coincidencias de proyecto de la familia. Las consultas filtran por tenant. Una versión ajena o inexistente devuelve 404. Una histórica, rechazada o con varios proyectos asociados produce 409. Los errores de escritura provocan una reversión.

La respuesta distingue `created`, `updated` y `unchanged`. Al aceptar una revisión solo cambia `quote_id` en el proyecto. Repetir una aceptación ya vinculada evita escrituras. La interfaz ofrece cerrar el diálogo o abrir el proyecto. Esta idempotencia se limita a la aceptación.

## Despliegue

El [workflow de GitHub Pages](.github/workflows/deploy.yml) usa Node 20, compila la SPA con la ruta base del repositorio y publica los archivos estáticos al recibir cambios en `main` o por ejecución manual. La API se aloja por separado en Render. La configuración de MySQL admite TLS con validación de la CA para Aiven. El destino de la base depende del entorno del servidor.

<a id="validacion"></a>

## Validación

- **Cliente.** Jasmine y Karma cubren los formularios, la navegación entre versiones, las restricciones históricas, el PDF y los botones de aceptación con HTTP simulado. El flujo se revisó también en el simulador móvil de Chrome en ambas orientaciones.
- **Servidor.** El ejecutor de Node.js combina pruebas con dobles y pruebas optativas con MySQL. La [prueba de aceptación](andamio-server/test/project-acceptance-integration.test.js) cubre solicitudes concurrentes, idempotencia, historial, importes y aislamiento. Otras pruebas ejercitan Express con JWT temporal y comparan registros antes y después de fallos SQL.
- **Citas del tablero.** [La prueba HTTP](andamio-server/test/board-appointment-integration.test.js) crea y vuelve a consultar citas de mañana, tarde y medianoche. Compara el JSON con MySQL en UTC, America/Mexico_City y Asia/Tokyo. Las pruebas de Angular cubren la presentación, los horarios ausentes y las tarjetas de cotizaciones y proyectos.
- **Evidencia y repetibilidad.** La validación real usó MySQL 8.0.44 aislado con ocho tablas InnoDB. El modo local recurrente de [isolated-db.cjs](andamio-server/test/isolated-db.cjs) exige seis tablas y excluye `projects`. El adaptador temporal y las comprobaciones adicionales que forzaron el orden de los bloqueos y errores tras crear o revincular proyectos no están incluidos en el repositorio.
- **Alcance.** La prueba concurrente de hasta seis solicitudes por operación no mide capacidad sostenida. El bloqueo por tenant puede serializar trabajos independientes del mismo negocio. Siguen pendientes la optimización del bundle y la comprobación de equivalencia exacta con producción.
