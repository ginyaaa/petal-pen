interface LockedFlowerPopupProps {
  message: string
  onClose: () => void
}

export default function LockedFlowerPopup({ message, onClose }: LockedFlowerPopupProps) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4">
      <div className="w-full max-w-72.5 rounded-[20px] bg-[#FFF6F3] p-5 shadow-[0_18px_30px_rgba(68,48,20,0.3)]">
        <p className="text-center text-[12px] leading-6 tracking-[1.5px] text-[#443014]">{message}</p>
        <button
          type="button"
          className="mt-4 w-full cursor-pointer rounded-[20px] bg-[#B0CA7C] px-4 py-2 text-[10px] leading-6.25 tracking-[1.5px] text-[#443014]"
          onClick={onClose}
        >
          Ok!
        </button>
      </div>
    </div>
  )
}
