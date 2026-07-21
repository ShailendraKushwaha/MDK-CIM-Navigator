import * as vscode from 'vscode'
import * as path from 'path'
import { OverrideRegistry } from './overrideRegistry'
import { scanCIMFiles } from './cimScanner'
import { executeOverrideCommand } from './overrideCommand'
import { CimDecorationProvider } from './decorationProvider'

const registry = new OverrideRegistry()
let internalNavigation = false

/**
 * Updates the 'mdkCimNavigator.canOverride' context key used by the
 * editor/title "Override It" button.
 *
 * The button is shown when the active file:
 *   - Is at least one directory deep inside the workspace
 *   - Does NOT live in a Z-prefixed folder (i.e. is not already an override)
 */
function updateCanOverrideContext(
    editor: vscode.TextEditor | undefined,
    workspaceRoot: string
) {
    let canOverride = false

    if (editor) {
        const relPath = editor.document.uri.fsPath
            .replace(workspaceRoot, '')
            .replace(/\\/g, '/')

        const segments = relPath.split('/').filter(Boolean)
        // Need at least one parent folder and that folder must not start with Z
        canOverride = segments.length >= 2 && !segments[0].startsWith('Z')
    }

    vscode.commands.executeCommand('setContext', 'mdkCimNavigator.canOverride', canOverride)
}

export async function activate(context: vscode.ExtensionContext) {

	console.log("Activated Extension");

    await scanCIMFiles(registry)

     if (internalNavigation) {
        console.log("Returned from here");
        return
    }

    // --- Register Explorer file decoration provider ---
    const decorationProvider = new CimDecorationProvider(registry)
    context.subscriptions.push(
        vscode.window.registerFileDecorationProvider(decorationProvider)
    )

    // --- Register the "Override It" command ---
    const overrideCmd = vscode.commands.registerCommand(
        'mdk-cim-navigator.overrideFile',
        () => executeOverrideCommand(registry, () => decorationProvider.refresh())
    )
    context.subscriptions.push(overrideCmd)

    const workspaceFolder = vscode.workspace.workspaceFolders?.[0]

    // Set initial context for whichever file is already open on activation
    if (workspaceFolder) {
        updateCanOverrideContext(vscode.window.activeTextEditor, workspaceFolder.uri.fsPath)
    }

    vscode.window.onDidChangeActiveTextEditor(async (editor) => {

    if (!editor) return

    const document = editor.document

    const wf = vscode.workspace.workspaceFolders?.[0]
    if (!wf) return

    // Update "Override It" button visibility for the newly focused file
    updateCanOverrideContext(editor, wf.uri.fsPath)

    const relativePath = document.uri.fsPath
        .replace(wf.uri.fsPath, "")
        .replace(/\\/g, "/")

    // check if file is a TARGET
    const source = registry.getSource(relativePath)

    if (source) {

        const action = await vscode.window.showWarningMessage(
            "Override exists for this page",
            "Open Override"
        )

        if (action === "Open Override") {

            const sourcePath = path.join(wf.uri.fsPath, source)

            const doc = await vscode.workspace.openTextDocument(sourcePath)
            await vscode.window.showTextDocument(doc, { preview: false })
        }

        return
    }

    // check if file is SOURCE
    const target = registry.getTarget(relativePath)

    if (target) {

        const action = await vscode.window.showInformationMessage(
            "This is an override file",
            "Open Original"
        )

        if (action === "Open Original") {

            const targetPath = path.join(wf.uri.fsPath, target)

            const doc = await vscode.workspace.openTextDocument(targetPath)
            await vscode.window.showTextDocument(doc, { preview: false })
        }
    }

})


// 	vscode.workspace.onDidOpenTextDocument(async (document) => {

//     const workspaceFolder = vscode.workspace.workspaceFolders?.[0]
//     if (!workspaceFolder) return

//     let relativePath = document.uri.fsPath
//         .replace(workspaceFolder.uri.fsPath, "")
//         .replace(/\\/g, "/")

//     // check if opened file is TARGET
//     const source = registry.getSource(relativePath)

//     if (source) {

//         const action = await vscode.window.showWarningMessage(
//             "⚠ Override exists for this page",
//             "Open Override"
//         )

//         if (action === "Open Override") {

//             internalNavigation = true
//             const sourcePath = path.join(workspaceFolder.uri.fsPath, source)

//             const doc = await vscode.workspace.openTextDocument(sourcePath)
//             await vscode.window.showTextDocument(doc)

//             internalNavigation = false
//         }

//         return
//     }

//     // check if opened file is SOURCE
//     const target = registry.getTarget(relativePath)

//     if (target) {

//         const action = await vscode.window.showInformationMessage(
//             "Original SAP MDK page exists",
//             "Open Original"
//         )

//         if (action === "Open Original") {

//             internalNavigation = true

//             const targetPath = path.join(workspaceFolder.uri.fsPath, target)

//             const doc = await vscode.workspace.openTextDocument(targetPath)
//             await vscode.window.showTextDocument(doc)

//             internalNavigation = false
//         }

//     }

// })

}

export function deactivate() {}