const figureSelect = document.getElementById("figure-select");
if (figureSelect) {
  const figureImage = document.getElementById("figure-image");
  const figureLink = document.getElementById("figure-link");
  const caption = document.getElementById("figure-caption");
  const showFigure = () => {
    const option = figureSelect.selectedOptions[0];
    figureImage.src = option.value;
    figureImage.alt = option.dataset.description;
    figureLink.href = option.value;
    figureLink.setAttribute("aria-label", "Open full-size figure: " + option.textContent);
    caption.textContent = option.dataset.caption;
  };
  figureSelect.addEventListener("change", showFigure);
  showFigure();
  figureSelect.closest(".figure-control").hidden = false;
}
