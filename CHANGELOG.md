# Changelog

All notable changes to this project will be documented in this file.

## 0.0.4

### Added

* Added **Override It** button in the editor title bar for any file inside a non-override folder.
* Added `mdk-cim-navigator.overrideFile` command that:
  * Creates a mirror file under the `Z`-prefixed folder (e.g. `SAPAssetManager/...` → `ZSAPAssetManager/...`).
  * Automatically copies the original file content to the new override file.
  * Fixes all relative import paths in JS / TS / JSX / TSX files so they remain valid from the new location.
  * Appends the corresponding `IntegrationPoints` entry to the nearest `.cim` file.
  * Refreshes the in-memory CIM registry and opens the newly created override file.
* Added custom SVG icon for the Override It button with separate light and dark theme variants.
* Added new extension icon featuring the MDK CIM Navigator branding.

## 0.0.3

### Fixed

* Fixed an issue where the extension could stop working or crash after multiple (6–8) navigations between original and overridden files.

### Removed

* Removed Mocha testing setup.
* Removed VS Code test CLI configuration.
* Removed the default "Hello World" command from the extension.
* Removed vulnerable dependencies from the project.

## 0.0.2

### Added

* Added bidirectional navigation between original and overridden files.
* Users can now navigate from:
  * Original → Overridden file
  * Overridden → Original file

## 0.0.1

### Added

* Initial release of the extension.
* Added functionality to detect overridden MDK files.
* Added navigation from original files to their overridden counterparts.
