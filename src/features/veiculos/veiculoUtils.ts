/** Placa sem traço/espaço, em maiúsculas — mesmo formato gravado pelo banco (trg_veiculo_normalizar). */
export function normalizarPlaca(placa: string | null | undefined): string | null {
  const p = (placa ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  return p || null
}

/** Padrão antigo (ABC1234) ou Mercosul (ABC1D23) — mesma regra do check da tabela `veiculos`. */
export function placaValida(placa: string): boolean {
  const p = normalizarPlaca(placa)
  return Boolean(p && /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p))
}

/** Sugestões do campo Marca (o usuário pode digitar qualquer outra). */
export const MARCAS_VEICULO = [
  'Audi', 'BMW', 'BYD', 'Caoa Chery', 'Chevrolet', 'Citroën', 'Dodge', 'Fiat', 'Ford', 'GWM', 'Honda', 'Hyundai',
  'Iveco', 'JAC', 'Jeep', 'Kia', 'Land Rover', 'Lexus', 'Mercedes-Benz', 'Mini', 'Mitsubishi', 'Nissan', 'Peugeot',
  'Porsche', 'RAM', 'Renault', 'Scania', 'Subaru', 'Suzuki', 'Toyota', 'Troller', 'Volkswagen', 'Volvo',
  'Yamaha', 'Kawasaki', 'Triumph', 'Harley-Davidson', 'Dafra', 'Shineray',
]
