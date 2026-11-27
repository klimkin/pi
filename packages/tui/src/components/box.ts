import { type Component, Container, type TuiMouseDispatchResult, type TuiMouseEvent } from "../tui.ts";
import { flattenLines, visibleWidth } from "../utils.ts";

type RenderCache = {
	width: number;
	bgSample: string | undefined;
	childLines: readonly string[];
	lines: string[];
};

/**
 * Box component - a container that applies padding and background to all children
 */
export class Box implements Component {
	children: Component[] = [];
	private paddingX: number;
	private paddingY: number;
	private bgFn?: (text: string) => string;
	// Concatenates the children with Container's per-child render cache and row lookup.
	private readonly content = new Container();

	// Cache for rendered output
	private cache?: RenderCache;

	constructor(paddingX = 1, paddingY = 1, bgFn?: (text: string) => string) {
		this.paddingX = paddingX;
		this.paddingY = paddingY;
		this.bgFn = bgFn;
	}

	addChild(component: Component): void {
		this.children.push(component);
		this.invalidateCache();
	}

	removeChild(component: Component): void {
		const index = this.children.indexOf(component);
		if (index !== -1) {
			this.children.splice(index, 1);
			this.invalidateCache();
		}
	}

	clear(): void {
		this.children = [];
		this.invalidateCache();
	}

	setBgFn(bgFn?: (text: string) => string): void {
		this.bgFn = bgFn;
		// Don't invalidate here - we'll detect bgFn changes by sampling output
	}

	setPaddingX(paddingX: number): void {
		this.paddingX = paddingX;
		this.invalidateCache();
	}

	private invalidateCache(): void {
		this.cache = undefined;
	}

	private matchCache(width: number, childLines: readonly string[], bgSample: string | undefined): boolean {
		const cache = this.cache;
		if (!cache || cache.width !== width || cache.bgSample !== bgSample) return false;
		if (cache.childLines === childLines) return true;
		if (cache.childLines.length !== childLines.length) return false;
		for (let index = 0; index < childLines.length; index++) {
			if (cache.childLines[index] !== childLines[index]) return false;
		}
		return true;
	}

	invalidate(): void {
		this.invalidateCache();
		this.content.children = this.children;
		this.content.invalidate();
	}

	handleMouse(event: TuiMouseEvent): TuiMouseDispatchResult | undefined {
		const contentWidth = Math.max(1, event.width - this.paddingX * 2);
		const contentX = event.x - this.paddingX;
		if (contentX < 0 || contentX >= contentWidth) return undefined;
		this.content.children = this.children;
		return this.content.handleMouse({
			...event,
			x: contentX,
			y: event.y - this.paddingY,
			width: contentWidth,
			height: Math.max(0, event.height - this.paddingY * 2),
		});
	}

	render(width: number): readonly string[] {
		const contentWidth = Math.max(1, width - this.paddingX * 2);
		// Check if bgFn output changed by sampling
		const bgSample = this.bgFn ? this.bgFn("test") : undefined;
		// Keep the child lines unpadded: children usually return the same string objects every
		// frame, so the cache check is a cheap identity comparison. Padding first would create
		// new strings that must be compared character by character.
		this.content.children = this.children;
		const childLines = this.content.render(contentWidth);
		if (this.matchCache(width, childLines, bgSample)) return this.cache!.lines;

		let result: string[];
		if (childLines.length === 0) {
			result = [];
		} else {
			const leftPad = " ".repeat(this.paddingX);
			result = [];
			// Top padding
			for (let i = 0; i < this.paddingY; i++) {
				result.push(this.applyBg("", width));
			}
			// Content
			for (const line of childLines) {
				result.push(this.applyBg(leftPad + line, width));
			}
			// Bottom padding
			for (let i = 0; i < this.paddingY; i++) {
				result.push(this.applyBg("", width));
			}
			flattenLines(result);
		}

		this.cache = { width, bgSample, childLines, lines: result };
		return result;
	}

	private applyBg(line: string, width: number): string {
		const visLen = visibleWidth(line);
		const padNeeded = Math.max(0, width - visLen);
		const padded = line + " ".repeat(padNeeded);
		// Already padded to width, so apply the background directly instead of measuring the line again.
		return this.bgFn ? this.bgFn(padded) : padded;
	}
}
