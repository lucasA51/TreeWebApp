/** Text from the locale files, where **two asterisks** mark what is bold. */
export function RichText({ children }: { children: string }) {
  return children.split("**").map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part));
}
