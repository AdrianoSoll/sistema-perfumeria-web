# Sistema Web de Gestión y Punto de Venta para Perfumería (Esencia Fina)

Sistema Full Stack empresarial diseñado para la administración integral de una perfumería especializada en fragancias **Árabes, de Diseñador y Nicho**, con soporte dual para la venta de **botellas selladas** y **fraccionamiento en Decants (3ml, 5ml y 10ml)**, control transaccional de inventario y auditoría nocturna automatizada.

---

## Tecnologías y Arquitectura

* **Backend:** Java 20, Spring Boot 4.1.0 (Spring Web, Spring Data JPA, Hibernate, Spring Security, JavaMailSender, Scheduling).
* **Seguridad y Autenticación:** JSON Web Tokens (`JWT` - `jjwt 0.11.5`) y control de acceso basado en roles (`ROLE_ADMIN` y `ROLE_CAJERO`) con `@PreAuthorize`.
* **Generación de Documentos:** `OpenPDF (LibrePDF 1.3.30)` para emisión de boletas de venta y actas de auditoría en memoria.
* **Frontend:** Angular (Standalone Components), TypeScript, RxJS, Chart.js (`ng2-charts`) para analítica gerencial en tiempo real.
* **Base de Datos:** MySQL 8.0 (`perfumeria_db`).

---

## Módulos Principales e Innovaciones del Proyecto

### 1. Punto de Venta Dual (Botellas Selladas y Venta de Decants)
* **POS de Botellas Selladas:** Catálogo interactivo con búsqueda instantánea por nombre, marca o categoría (`Árabe`, `Diseñador`, `Nicho`), validación de stock en tiempo real y descarga automática de boleta en PDF.
* **POS de Venta de Decants (3ml, 5ml y 10ml):** Módulo independiente accesible para el rol de **Cajero** y **Administrador** que muestra únicamente los perfumes abiertos con saldo disponible en mililitros, calculando en vivo cuántos decants rinde cada frasco y descontando los mililitros exactos del tanque líquido.

### 2. Administración de Decants y Algoritmo de Merma Automática
* **Conversión de Botella a Mililitros (`/api/perfumes/{id}/abrir-decant`):** Al abrir una botella sellada para fraccionamiento, el sistema descuenta `1 unidad` del stock físico y aplica automáticamente un **5% de merma técnica** (mínimo `3 ml`) por pérdida en atomizador y evaporación, sumando únicamente los mililitros útiles al tanque (`stock_decant`).
* **Simulador de Rentabilidad:** Calcula precios sugeridos por medida (`3ml`, `5ml`, `10ml`) y proyecta la recaudación total fraccionada frente a la venta de la botella cerrada.

### 3. Integridad Transaccional (`@Transactional`)
* El servicio `VentaService` garantiza operaciones atómicas mediante `@Transactional(rollbackFor = Exception.class)`. Si algún producto o decant del carrito no cuenta con stock o mililitros suficientes, se revierte toda la operación en la base de datos evitando inconsistencias.

### 4. Automatización: Demonio de Cierre de Caja y Auditoría Nocturna (`@Scheduled`)
El servidor cuenta con un motor autónomo (`AuditoriaCorreoService`) programado con `@Scheduled(cron = "0 0 22 * * *")` que se ejecuta todos los días a las **10:00 PM** (y cuenta con un disparador en vivo para demostraciones):
1. **Arqueo Financiero y Ganancia Neta:** Consolida los ingresos del día por método de pago (`Efectivo`, `Yape/Plin`, `Tarjetas/Transferencia`) y calcula la utilidad neta real descontando el costo proporcional de cada botella o decant vendido.
2. **Saneamiento Automático de Mermas:** Detecta tanques de decants con residuos invendibles (`1 ml` o `2 ml`, inferiores al decant mínimo de `3 ml`) y los purga automáticamente a `0 ml`.
3. **Detección de Quiebre de Stock:** Identifica perfumes con stock crítico (`<= 2 botellas`) para reposición urgente.
4. **Despacho de Acta Oficial por Correo (SMTP):** Genera el documento `Acta_Cierre_YYYY-MM-DD.pdf` en memoria y lo envía adjunto al correo del administrador.

---

## Roles del Sistema

| Módulo / Pestaña | Administrador (`ROLE_ADMIN`) | Cajero (`ROLE_CAJERO`) |
| :--- | :---: | :---: |
| **Punto de Venta (Botellas)** | Sí | Sí |
| **Venta de Decants (3ml, 5ml, 10ml)** | Sí | Sí |
| **Administrar Decants (Abrir botellas y fijar precios)** | Sí | No |
| **Gestión de Inventario (CRUD y Paginación)** | Sí | No |
| **Reportes, Gráficos Chart.js y Auditoría por Correo** | Sí | No |

---

## Ejecución del Proyecto

### 1. Backend (Spring Boot)
Configurar las variables de entorno o credenciales locales en `src/main/resources/application.properties`:
```properties
spring.datasource.url=jdbc:mysql://localhost:3306/perfumeria_db
spring.datasource.username=root
spring.datasource.password=tu_password
spring.mail.username=${MAIL_USERNAME:tu_correo@gmail.com}
spring.mail.password=${MAIL_PASSWORD:clave_de_aplicacion_16_letras}