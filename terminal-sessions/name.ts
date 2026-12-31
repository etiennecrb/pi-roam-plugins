/** "Terminal", then "Terminal 2" and on: the first of them not in `taken`. */
export function terminalName(word: string, taken: ReadonlySet<string>): string {
	for (let number = 1; ; number++) {
		const name = number === 1 ? word : `${word} ${number}`;
		if (!taken.has(name)) return name;
	}
}
