import * as vscode from 'vscode'
import { OverrideRegistry } from './overrideRegistry'

/**
 * Provides file decorations in the Explorer sidebar:
 *
 *  - Original file that has been overridden → amber badge "O"
 *    tooltip: "Has an override in the Z-folder"
 *
 *  - Override file (lives in a Z-prefixed folder) → green badge "Z"
 *    tooltip: "This is an override file"
 */
export class CimDecorationProvider implements vscode.FileDecorationProvider {

    private readonly _onDidChange = new vscode.EventEmitter<undefined>()
    readonly onDidChangeFileDecorations = this._onDidChange.event

    constructor(private readonly registry: OverrideRegistry) {}

    provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {

        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]
        if (!workspaceFolder) { return undefined }

        const relativePath = uri.fsPath
            .replace(workspaceFolder.uri.fsPath, '')
            .replace(/\\/g, '/')

        // Original file that has an override
        if (this.registry.getSource(relativePath)) {
            return {
                badge: 'O',
                tooltip: 'Override exists — file has been customised in the Z-folder',
                color: new vscode.ThemeColor('list.warningForeground')
            }
        }

        // Override file (source / Z-folder file)
        if (this.registry.getTarget(relativePath)) {
            return {
                badge: 'Z',
                tooltip: 'This is an override file',
                color: new vscode.ThemeColor('gitDecoration.addedResourceForeground')
            }
        }

        return undefined
    }

    /**
     * Triggers a full repaint of all decorated files.
     * Call this whenever the CIM registry is refreshed.
     */
    refresh(): void {
        this._onDidChange.fire(undefined)
    }
}
