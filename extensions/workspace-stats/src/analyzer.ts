/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';

export interface FileStatistics {
	readonly uri: vscode.Uri;
	readonly relativePath: string;
	readonly extension: string;
	readonly bytes: number;
	readonly lines: number;
	readonly binary: boolean;
}

export interface WorkspaceStatistics {
	readonly files: readonly FileStatistics[];
	readonly totalBytes: number;
	readonly totalLines: number;
	readonly binaryFiles: number;
	readonly truncated: boolean;
}

export interface ScanOptions {
	readonly maxFiles: number;
	readonly excludes: readonly string[];
	readonly includeBinaryFiles: boolean;
}

const workerCount = 8;

export async function scanWorkspace(
	options: ScanOptions,
	token: vscode.CancellationToken,
	onProgress: (completed: number, total: number) => void
): Promise<WorkspaceStatistics> {
	const exclude = options.excludes.length ? `{${options.excludes.join(',')}}` : undefined;
	const uris = await vscode.workspace.findFiles('**/*', exclude, options.maxFiles);
	const files: FileStatistics[] = [];
	let nextIndex = 0;
	let completed = 0;

	const scanNext = async (): Promise<void> => {
		while (nextIndex < uris.length) {
			if (token.isCancellationRequested) {
				throw new vscode.CancellationError();
			}

			const uri = uris[nextIndex++];
			const bytes = await vscode.workspace.fs.readFile(uri);
			const binary = isBinary(bytes);
			if (!binary || options.includeBinaryFiles) {
				files.push({
					uri,
					relativePath: vscode.workspace.asRelativePath(uri),
					extension: getExtension(uri),
					bytes: bytes.byteLength,
					lines: binary ? 0 : countLines(bytes),
					binary
				});
			}

			onProgress(++completed, uris.length);
		}
	};

	await Promise.all(Array.from({ length: Math.min(workerCount, uris.length) }, () => scanNext()));

	return {
		files,
		totalBytes: files.reduce((total, file) => total + file.bytes, 0),
		totalLines: files.reduce((total, file) => total + file.lines, 0),
		binaryFiles: files.filter(file => file.binary).length,
		truncated: uris.length === options.maxFiles
	};
}

function isBinary(bytes: Uint8Array): boolean {
	const sampleSize = Math.min(bytes.byteLength, 8192);
	for (let index = 0; index < sampleSize; index++) {
		if (bytes[index] === 0) {
			return true;
		}
	}
	return false;
}

function countLines(bytes: Uint8Array): number {
	let lines = 1;
	for (const byte of bytes) {
		if (byte === 10) {
			lines++;
		}
	}
	return lines;
}

function getExtension(uri: vscode.Uri): string {
	const name = uri.path.slice(uri.path.lastIndexOf('/') + 1);
	const separator = name.lastIndexOf('.');
	return separator < 0 ? '(none)' : name.slice(separator + 1).toLowerCase();
}
