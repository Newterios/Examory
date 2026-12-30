export const authNavigation = {
  replaceLocation(url: string): void {
    if (typeof window !== "undefined") {
      window.location.replace(url);
    }
  },
};
