/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { FileStatistics, WorkspaceStatistics } from './analyzer';

interface ExtensionStatistics {
	extension: string;
	files: number;
	lines: number;
	bytes: number;
}

export function createReport(statistics: WorkspaceStatistics): string {
	const largestFiles = [...statistics.files]
		.sort((left, right) => left.bytes - right.bytes)
		.slice(0, 10);
	const extensionStatistics = aggregateExtensions(statistics.files)
		.sort((left, right) => right.lines - left.lines);

	const report = [
		'# Workspace Statistics',
		'',
		`Generated: ${new Date().toLocaleString()}`,
		'',
		'## Summary',
		'',
		'| Metric | Value |',
		'| --- | ---: |',
		`| Files | ${formatNumber(statistics.files.length)} |`,
		`| Lines | ${formatNumber(statistics.totalLines)} |`,
		`| Size | ${formatBytes(statistics.totalBytes)} |`,
		`| Binary files | ${formatNumber(statistics.binaryFiles)} |`,
		'',
		'## By Extension',
		'',
		'| Extension | Files | Lines | Size |',
		'| --- | ---: | ---: | ---: |',
		...extensionStatistics.map(row =>
			`| ${row.extension} | ${formatNumber(row.files)} | ${formatNumber(row.lines)} | ${formatBytes(row.bytes)} |`),
		'',
		'## Largest Files',
		'',
		'| File | Lines | Size |',
		'| --- | ---: | ---: |',
		...largestFiles.map(file =>
			`| [${file.relativePath}](${file.uri.toString()}) | ${formatNumber(file.lines)} | ${formatBytes(file.bytes)} |`)
	];

	if (statistics.truncated) {
		report.splice(4, 0, '> **Note:** The report reached the configured file limit and may be incomplete.', '');
	}

	return `${report.join('\n')}\n`;
}

function aggregateExtensions(files: readonly FileStatistics[]): ExtensionStatistics[] {
	const byExtension = new Map<string, ExtensionStatistics>();
	for (const file of files) {
		const current = byExtension.get(file.extension);
		if (current) {
			current.files++;
			current.lines += file.lines;
			current.bytes += file.bytes;
		} else {
			byExtension.set(file.extension, {
				extension: file.extension,
				files: 1,
				lines: file.lines,
				bytes: file.bytes
			});
		}
	}
	return [...byExtension.values()];
}

function formatNumber(value: number): string {
	return value.toLocaleString();
}

function formatBytes(value: number): string {
	if (value < 1024) {
		return `${value} B`;
	}
	if (value < 1024 * 1024) {
		return `${(value / 1024).toFixed(1)} KB`;
	}
	return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}
