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
exports.executeOverrideCommand = executeOverrideCommand;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const cimScanner_1 = require("./cimScanner");
// ---------------------------------------------------------------------------
// Import-path fixer
// ---------------------------------------------------------------------------
/**
 * Rewrites all relative import/require paths in a JS/TS file so they remain
 * valid after the file is moved from originalAbsPath to overrideAbsPath.
 *
 * Only relative paths (starting with ./ or ../) are touched; bare module
 * specifiers (e.g. 'react') are left untouched.
 *
 * Limitation: handles string-literal paths only. Template-literal paths or
 * paths assembled via path.join() at runtime are NOT rewritten.
 */
function fixRelativeImports(content, originalAbsPath, overrideAbsPath) {
    const originalDir = path.dirname(originalAbsPath);
    const overrideDir = path.dirname(overrideAbsPath);
    // Matches any quoted string that looks like a relative path.
    // Works for: import ... from '...', require('...'), import('...')
    const relPathPattern = /(['"`])(\.\.?\/[^'"`\r\n]+)\1/g;
    return content.replace(relPathPattern, (_match, quote, importPath) => {
        // Resolve the import against the ORIGINAL file location
        const resolvedAbs = path.resolve(originalDir, importPath);
        // Re-express that absolute path as relative from the OVERRIDE location
        let newRelative = path.relative(overrideDir, resolvedAbs);
        // Normalise to forward slashes (Windows safety)
        newRelative = newRelative.replace(/\\/g, '/');
        // path.relative never adds a leading './' — ensure we do
        if (!newRelative.startsWith('.')) {
            newRelative = './' + newRelative;
        }
        return `${quote}${newRelative}${quote}`;
    });
}
// ---------------------------------------------------------------------------
// .cim file updater
// ---------------------------------------------------------------------------
/**
 * Finds the best .cim file to update for the given source file.
 * Strategy: prefer the .cim file whose parent directory is a common ancestor
 * of the source folder. Falls back to the first .cim found in the workspace.
 */
async function findTargetCimFile(sourceFolder, workspaceRoot) {
    const cimUris = await vscode.workspace.findFiles('**/*.cim');
    if (cimUris.length === 0) {
        return undefined;
    }
    // Prefer a .cim file that lives in the same directory as the source folder
    const sourceFolderParent = path.join(workspaceRoot, sourceFolder);
    for (const uri of cimUris) {
        if (path.dirname(uri.fsPath) === workspaceRoot) {
            return uri.fsPath;
        }
    }
    // Fallback: first cim file found
    return cimUris[0].fsPath;
}
/**
 * Appends a new IntegrationPoint entry to the .cim file using text-based
 * insertion so only the new line is added — the rest of the file is left
 * byte-for-byte identical, keeping git diffs minimal.
 *
 * Parse/stringify is used only for duplicate detection and the rare edge case
 * where IntegrationPoints does not yet exist.
 */
function addCimEntry(cimFilePath, sourceCimPath, targetCimPath) {
    const raw = fs.readFileSync(cimFilePath, 'utf8');
    const json = JSON.parse(raw);
    // --- Edge case: IntegrationPoints array is missing entirely ---
    if (!Array.isArray(json.IntegrationPoints)) {
        json.IntegrationPoints = [{ Source: sourceCimPath, Target: targetCimPath }];
        fs.writeFileSync(cimFilePath, JSON.stringify(json, null, 2), 'utf8');
        return;
    }
    // --- Duplicate guard (parse-based, no file write needed) ---
    const alreadyExists = json.IntegrationPoints.some((entry) => entry.Source === sourceCimPath && entry.Target === targetCimPath);
    if (alreadyExists) {
        return;
    }
    // --- Text-based insertion: find the IntegrationPoints closing ] ---
    // Walk character-by-character from the [ to find its matching ]
    const keyIdx = raw.indexOf('"IntegrationPoints"');
    const openBracket = raw.indexOf('[', keyIdx);
    let depth = 0;
    let closeBracket = -1;
    for (let i = openBracket; i < raw.length; i++) {
        if (raw[i] === '[') {
            depth++;
        }
        else if (raw[i] === ']') {
            depth--;
            if (depth === 0) {
                closeBracket = i;
                break;
            }
        }
    }
    if (openBracket === -1 || closeBracket === -1) {
        throw new Error('Could not locate IntegrationPoints array boundaries in .cim file');
    }
    // Detect indentation from existing entries; fall back to 4 spaces
    const arrayContent = raw.slice(openBracket + 1, closeBracket);
    const entryIndentM = arrayContent.match(/\n(\s+)\{/);
    const entryIndent = entryIndentM ? entryIndentM[1] : '        ';
    const innerIndentM = arrayContent.match(/\n(\s+)"Source"/);
    const innerIndent = innerIndentM ? innerIndentM[1] : entryIndent + '    ';
    // Format matches existing entries: { on own line, Source and Target each on own line
    const newEntry = `${entryIndent}{\n${innerIndent}"Source": "${sourceCimPath}",\n${innerIndent}"Target": "${targetCimPath}"\n${entryIndent}}`;
    // Find the last } inside the array (end of the previous entry) and insert after it
    const lastBrace = raw.lastIndexOf('}', closeBracket - 1);
    const updated = lastBrace > openBracket
        ? raw.slice(0, lastBrace + 1) + ',\n' + newEntry + '\n' + raw.slice(closeBracket)
        : raw.slice(0, openBracket + 1) + '\n' + newEntry + '\n' + raw.slice(closeBracket);
    fs.writeFileSync(cimFilePath, updated, 'utf8');
}
// ---------------------------------------------------------------------------
// Main command handler
// ---------------------------------------------------------------------------
/**
 * Executed when the user clicks "Override It".
 *
 * 1. Computes the ZFolder mirror path.
 * 2. Copies the file, fixing relative imports for JS/TS files.
 * 3. Adds the CIM entry to the nearest .cim file.
 * 4. Refreshes the in-memory registry and opens the new override file.
 */
async function executeOverrideCommand(registry, onRefresh) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage('MDK CIM Navigator: No active file to override.');
        return;
    }
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        vscode.window.showErrorMessage('MDK CIM Navigator: No workspace folder open.');
        return;
    }
    const workspaceRoot = workspaceFolder.uri.fsPath;
    const originalAbsPath = editor.document.uri.fsPath;
    // Build workspace-relative path with leading slash (matches registry format)
    const relativePath = originalAbsPath
        .replace(workspaceRoot, '')
        .replace(/\\/g, '/');
    // Segments: ['', 'SAPAssetManager', 'Rules', 'Common', 'File.js'] → filter gives real parts
    const segments = relativePath.split('/').filter(Boolean);
    if (segments.length < 2) {
        vscode.window.showWarningMessage('MDK CIM Navigator: File must be inside a sub-folder to create an override.');
        return;
    }
    const sourceFolder = segments[0]; // e.g. SAPAssetManager
    const overrideFolder = 'Z' + sourceFolder; // e.g. ZSAPAssetManager
    const restPath = segments.slice(1).join('/'); // e.g. Rules/Common/File.js
    // Don't override files already in a Z-prefixed folder
    if (sourceFolder.startsWith('Z')) {
        vscode.window.showWarningMessage('MDK CIM Navigator: This file is already inside an override folder.');
        return;
    }
    // Build target CIM-entry paths (leading-slash, workspace-relative)
    const targetCimPath = `/${relativePath.replace(/^\//, '')}`; // original
    const sourceCimPath = `/${overrideFolder}/${restPath}`; // override
    // Don't create a duplicate if this file is already registered as overridden
    if (registry.getSource(targetCimPath)) {
        vscode.window.showWarningMessage('MDK CIM Navigator: An override for this file already exists in the CIM registry.');
        return;
    }
    const overrideAbsPath = path.join(workspaceRoot, overrideFolder, restPath);
    // Guard: don't overwrite an existing file without confirmation
    if (fs.existsSync(overrideAbsPath)) {
        const choice = await vscode.window.showWarningMessage(`Override file already exists at ${overrideFolder}/${restPath}. Overwrite it?`, 'Yes', 'No');
        if (choice !== 'Yes') {
            return;
        }
    }
    // Find the .cim file to update
    const cimFilePath = await findTargetCimFile(sourceFolder, workspaceRoot);
    if (!cimFilePath) {
        vscode.window.showErrorMessage('MDK CIM Navigator: No .cim file found in workspace.');
        return;
    }
    // --- Read original content ---
    const originalContent = fs.readFileSync(originalAbsPath, 'utf8');
    // --- Fix imports for JS/TS files ---
    const ext = path.extname(originalAbsPath).toLowerCase();
    const isScript = ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'].includes(ext);
    const overrideContent = isScript
        ? fixRelativeImports(originalContent, originalAbsPath, overrideAbsPath)
        : originalContent;
    // --- Write the override file (create directories as needed) ---
    fs.mkdirSync(path.dirname(overrideAbsPath), { recursive: true });
    fs.writeFileSync(overrideAbsPath, overrideContent, 'utf8');
    // --- Update the .cim file ---
    try {
        addCimEntry(cimFilePath, sourceCimPath, targetCimPath);
    }
    catch (err) {
        vscode.window.showErrorMessage(`MDK CIM Navigator: Failed to update .cim file — ${err.message}`);
        return;
    }
    // --- Refresh the in-memory registry and repaint Explorer decorations ---
    await (0, cimScanner_1.scanCIMFiles)(registry);
    onRefresh?.();
    // --- Open the newly created override file ---
    const doc = await vscode.workspace.openTextDocument(overrideAbsPath);
    await vscode.window.showTextDocument(doc, { preview: false });
    vscode.window.showInformationMessage(`Override created: ${overrideFolder}/${restPath}`);
}
//# sourceMappingURL=overrideCommand.js.map