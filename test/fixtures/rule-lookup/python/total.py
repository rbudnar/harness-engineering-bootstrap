def total(quantities):
    if any(quantity < 0 for quantity in quantities):
        raise ValueError("Negative quantity")
    return sum(quantities)
