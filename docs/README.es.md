# ContextLint

**Comprueba que las instrucciones de tu asistente de IA siguen coincidiendo con tu código.**

Detecta rutas que ya no existen, scripts de npm eliminados y enlaces locales de Markdown rotos. Cada aviso incluye archivo, línea, explicación y la referencia comprobada.

El análisis funciona en local: sin cuenta, sin llamadas a modelos, sin telemetría y sin ejecutar scripts del proyecto. No necesita instalar dependencias.

## Empezar

Necesitas Node.js 22 o superior y Git para clonar el repositorio.

```sh
git clone https://github.com/Mangelgf98/contextlint.git
cd contextlint
node bin/contextlint.mjs examples/demo
```

La demo muestra cuatro avisos intencionados y termina con código **1**. Puedes repetirla las veces que quieras. Para analizar tu propio proyecto desde la carpeta de ContextLint, pasa su ruta al comando.

```powershell
node bin/contextlint.mjs "D:\Proyectos\Mi App"
```

Para disponer del comando global, ejecuta opcionalmente `npm link` desde la carpeta de la herramienta. Después puedes usar `contextlint` en tu proyecto.

## Informe visual

```sh
contextlint . --format html --output auditoria.html
```

Abre el HTML generado en tu navegador. Incluye filtros por regla, búsqueda, lista de documentos revisados, excepciones y elementos omitidos. Funciona sin conexión y no carga recursos externos.

El archivo de salida se crea únicamente cuando lo solicitas. No se sobrescriben archivos existentes. Los informes y diagnósticos de esta versión están en inglés.

## Qué comprueba

| Regla | Comprobación |
| --- | --- |
| CL001 | Rutas concretas entre comillas invertidas. En un `SKILL.md` se buscan desde la carpeta de la skill. En los demás documentos, desde la raíz del proyecto |
| CL002 | Comandos simples de scripts npm, respecto al package.json más cercano al documento |
| CL003 | Enlaces locales de Markdown, respecto a la ubicación del documento |

Descubre automáticamente archivos `AGENTS.md`, `CLAUDE.md`, `SKILL.md` y determinadas reglas de editores. Por ejemplo, si una skill menciona `references/guia.md`, ContextLint busca ese recurso junto a su `SKILL.md`. Una ruta que empieza por `/` se comprueba desde la raíz del proyecto. Puedes seleccionar documentos concretos mediante `--file` o la configuración JSON.

No comprueba el significado completo de las instrucciones, enlaces externos, anclas de encabezados ni seguridad del código. Los avisos ofrecen evidencias para revisar; las coincidencias de nombres de archivo son sugerencias, no correcciones automáticas.

## Códigos de salida

- **0:** las comprobaciones realizadas pasan; revisa los elementos omitidos.
- **1:** hay referencias que revisar.
- **2:** error de argumentos, configuración o análisis incompleto.

La demostración incluye errores intencionales. Ejecuta `npm run demo` desde la carpeta de ContextLint y abre el HTML generado dentro de reports. Que termine con código 1 es lo esperado.

Consulta la [documentación completa](../README.md), las [reglas y límites](rules.md) y la [política de seguridad](../SECURITY.md).

## Apoyar el proyecto

ContextLint es software libre con [licencia MIT](../LICENSE). Todas las funciones están disponibles para todos.

[Apoyar el mantenimiento mediante PayPal](https://www.paypal.com/paypalme/Miguelangelgf98).
