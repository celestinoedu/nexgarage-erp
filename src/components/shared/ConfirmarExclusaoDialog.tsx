import * as React from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface ConfirmarExclusaoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  titulo: string
  /** O que será excluído, em destaque (ex.: nome do cliente). */
  alvo: string
  /** Consequência explicada ao usuário. */
  aviso?: string
  onConfirmar: () => Promise<unknown>
  mensagemSucesso?: string
}

/** Confirmação explícita para exclusões — nunca uma ação de um clique só (design-system § 6). */
export function ConfirmarExclusaoDialog({
  open,
  onOpenChange,
  titulo,
  alvo,
  aviso = 'Esta ação não pode ser desfeita. Se o cadastro já foi usado, prefira desmarcar "Ativo" para ocultá-lo.',
  onConfirmar,
  mensagemSucesso = 'Excluído.',
}: ConfirmarExclusaoDialogProps) {
  const [excluindo, setExcluindo] = React.useState(false)

  async function confirmar() {
    setExcluindo(true)
    try {
      await onConfirmar()
      toast.success(mensagemSucesso)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir agora.')
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            Você vai excluir <strong className="text-slate-800">{alvo}</strong>. {aviso}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Manter
          </Button>
          <Button type="button" variant="destructive" onClick={confirmar} disabled={excluindo}>
            {excluindo ? <Loader2 className="animate-spin" /> : <Trash2 />}
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
