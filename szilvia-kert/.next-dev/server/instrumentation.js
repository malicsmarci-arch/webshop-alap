"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
(() => {
var exports = {};
exports.id = "instrumentation";
exports.ids = ["instrumentation"];
exports.modules = {

/***/ "(instrument)/./src/instrumentation.ts":
/*!********************************!*\
  !*** ./src/instrumentation.ts ***!
  \********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

eval("__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   register: () => (/* binding */ register)\n/* harmony export */ });\nasync function register() {\n    if (true) return;\n    const { configIssues } = await __webpack_require__.e(/*! import() */ \"_instrument_src_server_env_ts\").then(__webpack_require__.bind(__webpack_require__, /*! @/server/env */ \"(instrument)/./src/server/env.ts\"));\n    const { log } = await __webpack_require__.e(/*! import() */ \"_instrument_src_server_log_ts\").then(__webpack_require__.bind(__webpack_require__, /*! @/server/log */ \"(instrument)/./src/server/log.ts\"));\n    for (const issue of configIssues())log.warn(`konfiguráció: ${issue}`);\n}\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKGluc3RydW1lbnQpLy4vc3JjL2luc3RydW1lbnRhdGlvbi50cyIsIm1hcHBpbmdzIjoiOzs7O0FBQU8sZUFBZUE7SUFDcEIsSUFBSUMsSUFBOEUsRUFBRTtJQUNwRixNQUFNLEVBQUVHLFlBQVksRUFBRSxHQUFHLE1BQU0sa0xBQXNCO0lBQ3JELE1BQU0sRUFBRUMsR0FBRyxFQUFFLEdBQUcsTUFBTSxrTEFBc0I7SUFDNUMsS0FBSyxNQUFNQyxTQUFTRixlQUFnQkMsSUFBSUUsSUFBSSxDQUFDLENBQUMsY0FBYyxFQUFFRCxPQUFPO0FBQ3ZFIiwic291cmNlcyI6WyIvaG9tZS91c2VyL3dlYnNob3AtYWxhcC9zemlsdmlhLWtlcnQvc3JjL2luc3RydW1lbnRhdGlvbi50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJleHBvcnQgYXN5bmMgZnVuY3Rpb24gcmVnaXN0ZXIoKSB7XG4gIGlmIChwcm9jZXNzLmVudi5ORVhUX1JVTlRJTUUgIT09IFwibm9kZWpzXCIgfHwgcHJvY2Vzcy5lbnYuTk9ERV9FTlYgIT09IFwicHJvZHVjdGlvblwiKSByZXR1cm47XG4gIGNvbnN0IHsgY29uZmlnSXNzdWVzIH0gPSBhd2FpdCBpbXBvcnQoXCJAL3NlcnZlci9lbnZcIik7XG4gIGNvbnN0IHsgbG9nIH0gPSBhd2FpdCBpbXBvcnQoXCJAL3NlcnZlci9sb2dcIik7XG4gIGZvciAoY29uc3QgaXNzdWUgb2YgY29uZmlnSXNzdWVzKCkpIGxvZy53YXJuKGBrb25maWd1csOhY2nDszogJHtpc3N1ZX1gKTtcbn1cbiJdLCJuYW1lcyI6WyJyZWdpc3RlciIsInByb2Nlc3MiLCJlbnYiLCJORVhUX1JVTlRJTUUiLCJjb25maWdJc3N1ZXMiLCJsb2ciLCJpc3N1ZSIsIndhcm4iXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZVJvb3QiOiIifQ==\n//# sourceURL=webpack-internal:///(instrument)/./src/instrumentation.ts\n");

/***/ })

};
;

// load runtime
var __webpack_require__ = require("./webpack-runtime.js");
__webpack_require__.C(exports);
var __webpack_exec__ = (moduleId) => (__webpack_require__(__webpack_require__.s = moduleId))
var __webpack_exports__ = (__webpack_exec__("(instrument)/./src/instrumentation.ts"));
module.exports = __webpack_exports__;

})();