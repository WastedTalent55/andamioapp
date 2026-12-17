# Andamio — Hoja de ruta del producto

## Visión

Construir una plataforma integral de gestión comercial, operativa y financiera para profesionales independientes y pequeños prestadores de servicios.

Andamio busca simplificar la administración de un negocio de servicios, desde el primer contacto con un cliente hasta el seguimiento de la rentabilidad de cada trabajo.

## Estado general del producto

| Fase | Objetivo | Estado |
|---|---|---|
| 01 | Gestión comercial y cotizaciones | Completada funcionalmente |
| 02 | Gestión de proyectos y control financiero | En desarrollo |
| 03 | Consolidación y calidad del producto | Planificada |
| 04 | Validación comercial | Propuesta |
| 05 | Crecimiento y escalabilidad | Propuesta |

Las casillas marcadas describen capacidades disponibles en el código. La validación local de un flujo no certifica su despliegue ni la equivalencia exacta con producción.

---

## Fase 01 — Gestión comercial y cotizaciones

**Estado: Completada funcionalmente.**

### Objetivo

Digitalizar el proceso comercial de los profesionales independientes, proporcionando herramientas para organizar clientes y elaborar propuestas económicas profesionales.

### Gestión de clientes

- [x] Registro de clientes.
- [x] Consulta y administración de información.
- [x] Gestión de domicilios.
- [x] Asociación de clientes con evaluaciones y cotizaciones.

### Evaluaciones

- [x] Registro de evaluaciones de servicios.
- [x] Asociación con clientes.
- [x] Generación de cotizaciones a partir de evaluaciones.

### Cotizaciones

- [x] Creación de cotizaciones directas.
- [x] Creación de cotizaciones desde evaluaciones.
- [x] Administración de partidas de mano de obra y materiales.
- [x] Cálculo de importes y totales.
- [x] Configuración de anticipos.
- [x] Condiciones especiales del servicio.
- [x] Administración de estados.
- [x] Historial de versiones con estado, importe, anticipo y distinción entre la versión vigente y la visualizada.
- [x] Consulta histórica de solo lectura, descarga de PDF por versión y regreso a la vigente.
- [x] Generación de documentos PDF.

### Personalización

- [x] Configuración de información del negocio.
- [x] Personalización de identidad comercial.
- [x] Incorporación de identidad visual en cotizaciones.

### Autenticación

- [x] Registro mediante correo electrónico.
- [x] Inicio de sesión mediante correo y contraseña.
- [x] Inicio de sesión mediante Google.
- [x] Verificación de correo electrónico.
- [x] Autenticación mediante JWT.
- [x] Correos electrónicos transaccionales.

### Experiencia de usuario

- [x] Dashboard principal.
- [x] Acciones rápidas.
- [x] Adaptación a dispositivos móviles.
- [x] Indicadores de gestión comercial.

### Infraestructura

- [x] Compilación y publicación del frontend en GitHub Pages mediante GitHub Actions.
- [x] Configuración de la API para Render y de la conexión MySQL con TLS para Aiven.
- [x] Arquitectura multitenant.
- [x] Integración de correo electrónico.

### Resultado

Una base funcional que permite gestionar el proceso comercial desde el registro del cliente hasta la aceptación de una propuesta económica.

---

## Fase 02 — Gestión de proyectos y control financiero

**Estado: En desarrollo.**

### Objetivo

Extender el flujo comercial hacia la ejecución de los trabajos contratados, manteniendo trazabilidad entre cotizaciones, proyectos y resultados económicos.

### Gestión de proyectos

- [x] Creación de proyectos desde cotizaciones.
- [x] Listado de proyectos.
- [x] Consulta de información individual.
- [x] Consulta del estado y actualización de datos operativos mediante la API.
- [ ] Completar la edición de proyectos desde la interfaz.
- [x] Registro de fechas.
- [x] Registro de notas.
- [x] Tablero de seguimiento.
- [x] Aceptación desde el tablero y la vista previa con confirmación y acceso al proyecto.
- [ ] Validación integral del ciclo de vida de los proyectos.

### Integridad comercial

- [x] Crear el proyecto y aceptar la cotización en una transacción al guardar el formulario. Cancelar conserva el estado anterior.
- [x] Coordinar la vinculación por familia en el servicio y detectar proyectos duplicados. La restricción SQL de unicidad cubre cada versión individual.
- [x] Mantener el importe contratado hasta la aceptación de la revisión y conservar los datos operativos y estados históricos.
- [x] Validar idempotencia, solicitudes concurrentes, reversión de escrituras y aislamiento entre negocios en MySQL real.

Los PDF históricos se regeneran con la marca y los términos generales vigentes. La conservación de copias inmutables queda fuera del alcance actual.

### Control financiero

La cotización permite calcular un anticipo. El registro de cobros efectivos y los siguientes controles financieros están pendientes.

- [ ] Seguimiento de ingresos por proyecto.
- [ ] Registro y seguimiento de anticipos.
- [ ] Control de pagos pendientes.
- [ ] Registro de gastos.
- [ ] Control de costos de materiales.
- [ ] Seguimiento de costos de mano de obra.
- [ ] Cálculo de utilidad por proyecto.
- [ ] Indicadores de rentabilidad.

### Resultado esperado

Permitir que el profesional administre sus trabajos contratados y comprenda su situación económica desde una misma plataforma.

---

## Fase 03 — Consolidación y calidad del producto

**Estado: Planificada.**

### Objetivo

Fortalecer la estabilidad, seguridad, rendimiento y mantenibilidad de Andamio.

### Calidad de software

- [ ] Ampliar la cobertura de pruebas unitarias.
- [ ] Ampliar las pruebas de integración.
- [ ] Incorporar pruebas de flujos completos.
- [ ] Adaptar la infraestructura local de pruebas aisladas para incluir proyectos.
- [ ] Incorporar a la suite recurrente las comprobaciones temporales de bloqueo y reversión de la vinculación.
- [ ] Verificar la correspondencia entre esquemas de referencia, migraciones y campos de verificación de correo.
- [ ] Fortalecer la prevención de regresiones.

### Seguridad

- [ ] Revisar sistemáticamente el aislamiento multitenant.
- [ ] Revisar mecanismos de autenticación y autorización.
- [ ] Fortalecer la validación de entradas.
- [ ] Revisar dependencias y vulnerabilidades.
- [ ] Mejorar la gestión de errores.

### Rendimiento

- [ ] Optimizar el tamaño del bundle de Angular y los estilos de componentes.
- [ ] Medir el impacto del bloqueo por tenant bajo carga sostenida.
- [ ] Revisar la carga de dependencias.
- [ ] Evaluar estrategias de carga diferida.
- [ ] Revisar consultas e índices de base de datos.
- [ ] Medir tiempos de respuesta de la API.

### Experiencia de usuario

- [x] Conservar las fechas de calendario de proyectos entre zonas horarias.
- [x] Conservar la fecha y hora local de la cita en las tarjetas de evaluación del tablero.
- [ ] Consolidar la consistencia visual.
- [ ] Revisar accesibilidad.
- [ ] Optimizar flujos de navegación.
- [ ] Mejorar estados de carga y retroalimentación.
- [ ] Validar la experiencia en distintos dispositivos.

### Documentación

- [ ] Verificar una instalación limpia y documentar las diferencias de entorno.
- [ ] Documentar los contratos de la API.
- [ ] Mantener actualizada la documentación arquitectónica.
- [ ] Documentar procedimientos de pruebas y despliegue.

### Resultado esperado

Una plataforma estable y mantenible, preparada para incorporar usuarios externos de manera controlada.

---

## Fase 04 — Validación comercial

**Estado: Propuesta.**

### Objetivo

Validar la utilidad de Andamio mediante su utilización por profesionales independientes en escenarios reales.

### Actividades propuestas

- [ ] Identificar usuarios piloto.
- [ ] Realizar pruebas de usabilidad.
- [ ] Recopilar retroalimentación.
- [ ] Identificar necesidades operativas recurrentes.
- [ ] Medir la adopción de funcionalidades.
- [ ] Mejorar el proceso de incorporación de usuarios.
- [ ] Evaluar modelos de monetización.
- [ ] Definir una propuesta comercial sostenible.
- [ ] Revisar requisitos legales y de privacidad.

### Resultado esperado

Obtener evidencia sobre el valor del producto, identificar oportunidades de mejora y establecer prioridades basadas en necesidades reales.

---

## Fase 05 — Crecimiento y escalabilidad

**Estado: Propuesta.**

### Objetivo

Evolucionar Andamio hacia una plataforma comercial sostenible, capaz de atender una base creciente de usuarios.

### Áreas potenciales de evolución

- Administración de planes y suscripciones.
- Automatización de procesos administrativos.
- Reportes financieros avanzados.
- Capacidades adicionales de personalización.
- Colaboración entre usuarios de un mismo negocio.
- Integraciones con servicios externos.
- Monitoreo y observabilidad.
- Optimización de infraestructura.
- Estrategias de respaldo y recuperación.
- Escalabilidad operativa.

El alcance definitivo de esta fase dependerá de los resultados obtenidos durante la validación comercial.

---

## Principios de desarrollo

La evolución de Andamio se guía por los siguientes principios:

1. Priorizar funcionalidades que resuelvan necesidades reales.
2. Mantener una experiencia de usuario sencilla y profesional.
3. Proteger la información de cada negocio.
4. Preservar la integridad y trazabilidad de los datos.
5. Favorecer soluciones mantenibles.
6. Evitar complejidad técnica innecesaria.
7. Validar las funcionalidades antes de ampliar su alcance.
8. Evolucionar el producto de manera incremental.

## Indicadores de éxito

A medida que el producto evolucione, se podrán evaluar indicadores como:

- Tiempo requerido para elaborar una cotización.
- Conversión de cotizaciones en proyectos.
- Adopción de funcionalidades.
- Retención de usuarios.
- Satisfacción de los profesionales.
- Reducción de errores operativos.
- Disponibilidad y rendimiento de la plataforma.

## Documentación relacionada

- [README](./README.md)
- [Arquitectura de software](./ARCHITECTURE.md)
