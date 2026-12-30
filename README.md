# Spartan Salary

Tus horas, tu recibo y tu sueldo bajo control (CCT Petroleros Privados · Río Negro y Neuquén).

- **Web / app instalable:** https://spartansalary.github.io (raíz del repositorio, GitHub Pages)
- **Servidor:** Google Apps Script + Google Sheets (carpeta `apps-script/`)
- **Notificaciones:** Firebase Cloud Messaging (opcional)

## Puesta en marcha del servidor (Apps Script)

1. Creá una **planilla nueva** de Google Sheets (va a ser la planilla principal). Ponele `Spartan Salary`.
2. En la planilla: **Extensiones → Apps Script**.
3. En el editor:
   - Borrá el contenido de `Código.gs` y pegá todo `apps-script/Code.gs`.
   - **+ → Secuencia de comandos**, nombrala `motor` y pegá `apps-script/motor.gs`.
   - **Configuración del proyecto (⚙️) → Mostrar el archivo de manifiesto "appsscript.json"** y reemplazalo por `apps-script/appsscript.json`.
4. Guardá. Recargá la planilla: aparece el menú **Spartan Salary → Crear o restablecer administrador**. Creá tu usuario y contraseña (Google te pide autorizar la primera vez).
5. **Implementar → Nueva implementación → Tipo: Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
   - Copiá la URL que termina en `/exec`.
6. Pegá esa URL en `config.js` (`API: '...'`).
7. Para los recordatorios diarios: en el editor elegí la función `activarAvisosProgramados` y tocá **Ejecutar** una vez.
8. (Opcional, notificaciones al celular) **Configuración del proyecto → Propiedades del script → `FCM_SERVICE_ACCOUNT`** con el JSON de la cuenta de servicio de Firebase, y la configuración web de Firebase en `config.js`.

Cada vez que cambies `Code.gs`: **Implementar → Administrar implementaciones → ✏️ → Versión: nueva → Implementar** (la URL no cambia).

Para restaurar contraseñas por correo: el manifiesto tiene que incluir `script.send_mail`. Elegí la función `probarCorreo`, tocá **Ejecutar** una vez y aceptá el permiso.

## Datos

- Planilla principal: Usuarios (oculta), Avisos, Escala, Valores, Paritarias, Feriados, Lugares, Resumenes, Ubicaciones, Uso_, Dispositivos.
- Cada usuario tiene su planilla: Días, Diagrama, Francos, Recibos, Deuda, Vacaciones, Perfil.
- El PDF del recibo se lee en el dispositivo y **no se sube**: solo se guardan los números.

## Pruebas

```
npm test        # motor, servidor (simulador de Apps Script) y lectura de recibos
npm run e2e     # prueba completa en Chrome con Playwright
npm run dev     # web local en http://localhost:8080 (usuario admin / claveSegura1)
```
