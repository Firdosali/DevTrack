import { Surface } from "../ui/Surface";

export function FormLayout({ title, description, children, onSubmit }) {
  return (
    <Surface className="auth-form" padding="regular">
      <header className="auth-form__header">
        <h2 className="auth-form__title">{title}</h2>
        <p className="auth-form__description">{description}</p>
      </header>
      <form className="auth-form__form" noValidate onSubmit={onSubmit}>
        {children}
      </form>
    </Surface>
  );
}
