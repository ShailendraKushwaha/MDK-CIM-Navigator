"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.CimDecorationProvider = void 0;
const vscode = __importStar(require("vscode"));
/**
 * Provides file decorations in the Explorer sidebar:
 *
 *  - Original file that has been overridden → amber badge "O"
 *    tooltip: "Has an override in the Z-folder"
 *
 *  - Override file (lives in a Z-prefixed folder) → green badge "Z"
 *    tooltip: "This is an override file"
 */
class CimDecorationProvider {
    registry;
    _onDidChange = new vscode.EventEmitter();
    onDidChangeFileDecorations = this._onDidChange.event;
    constructor(registry) {
        this.registry = registry;
    }
    provideFileDecoration(uri) {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            return undefined;
        }
        const relativePath = uri.fsPath
            .replace(workspaceFolder.uri.fsPath, '')
            .replace(/\\/g, '/');
        // Original file that has an override
        if (this.registry.getSource(relativePath)) {
            return {
                badge: 'O',
                tooltip: 'Override exists — file has been customised in the Z-folder',
                color: new vscode.ThemeColor('list.warningForeground')
            };
        }
        // Override file (source / Z-folder file)
        if (this.registry.getTarget(relativePath)) {
            return {
                badge: 'Z',
                tooltip: 'This is an override file',
                color: new vscode.ThemeColor('gitDecoration.addedResourceForeground')
            };
        }
        return undefined;
    }
    /**
     * Triggers a full repaint of all decorated files.
     * Call this whenever the CIM registry is refreshed.
     */
    refresh() {
        this._onDidChange.fire(undefined);
    }
}
exports.CimDecorationProvider = CimDecorationProvider;
//# sourceMappingURL=decorationProvider.js.map