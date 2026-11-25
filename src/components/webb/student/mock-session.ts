/** Presentation-only student session for the Webb mockup. */
export function isStudentSignedIn(): boolean {
  return window.localStorage.getItem("webb-demo-student-auth") === "true";
}
export function setStudentSignedIn(signedIn: boolean): void {
  if (signedIn) window.localStorage.setItem("webb-demo-student-auth", "true");
  else window.localStorage.removeItem("webb-demo-student-auth");
}
