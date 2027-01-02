// A file the page fetches by its address.
declare module "*.json?url" {
	const address: string;
	export default address;
}
