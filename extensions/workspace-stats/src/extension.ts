/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';
import { scanWorkspace, ScanOptions, WorkspaceStatistics } from './analyzer';
import { createReport } from './report';

const generateReportCommand = 'workspaceStats.generateReport';
const copyLastReportCommand = 'workspaceStats.copyLastReport';

export function activate(context: vscode.ExtensionContext): void {
	let lastReport: string | undefined;
	const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
	status.command = generateReportCommand;
	status.name = 'Workspace Statistics';
	status.text = '$(graph) Workspace Stats';
	status.tooltip = 'Generate a workspace statistics report';
	status.show();

	const generateReport = vscode.commands.registerCommand(generateReportCommand, async () => {
		if (!vscode.workspace.workspaceFolders?.length) {
			await vscode.window.showInformationMessage('Open a folder or workspace to generate statistics.');
			return;
		}

		const options = readOptions();
		const statistics = await vscode.window.withProgress({
			location: vscode.ProgressLocation.Notification,
			title: 'Scanning workspace files',
			cancellable: true
		}, async (progress, token) => {
			let lastCompleted = 0;
			return scanWorkspace(options, token, (completed, total) => {
				const increment = total === 0 ? 0 : ((completed - lastCompleted) / total) * 100;
				lastCompleted = completed;
				progress.report({
					increment,
					message: `${completed} of ${total} files`
				});
			});
		});

		lastReport = createReport(statistics);
		await vscode.commands.executeCommand('setContext', 'workspaceStats.hasReport', true);
		updateStatus(status, statistics);

		const document = await vscode.workspace.openTextDocument({
			content: lastReport,
			language: 'markdown'
		});
		await vscode.window.showTextDocument(document, { preview: true });
	});

	const copyLastReport = vscode.commands.registerCommand(copyLastReportCommand, async () => {
		if (lastReport) {
			await vscode.env.clipboard.writeText(lastReport);
			await vscode.window.showInformationMessage('Workspace statistics report copied.');
		}
	});

	context.subscriptions.push(status, generateReport, copyLastReport);
}

function readOptions(): ScanOptions {
	const configuration = vscode.workspace.getConfiguration('workspaceStats');
	return {
		maxFiles: configuration.get<number>('maxFiles') || 5000,
		excludes: configuration.get<readonly string[]>('exclude') || [],
		includeBinaryFiles: configuration.get<boolean>('includeBinaryFiles') || false
	};
}

function updateStatus(status: vscode.StatusBarItem, statistics: WorkspaceStatistics): void {
	status.text = `$(graph) ${statistics.files.length.toLocaleString()} files`;
	status.tooltip = `${statistics.totalLines.toLocaleString()} lines across ${statistics.files.length.toLocaleString()} files`;
}
