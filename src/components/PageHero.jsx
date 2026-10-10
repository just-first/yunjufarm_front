export default function PageHero({ eyebrow, title, description, image = '/images/hero-field.jpg' }) {
  return (
    <section className="page-hero">
      <img className="page-hero__bg" src={image} alt="" />
      <div className="page-hero__inner">
        {eyebrow && <p className="hero__eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-hero__desc">{description}</p>}
      </div>
    </section>
  )
}
