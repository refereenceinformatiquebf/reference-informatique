/**
 * Ce qui s'est passé AVANT l'affichage de la liste « À relancer », dit clairement à l'assistant :
 * des clients ont payé entre-temps (retirés de la liste), ou le paiement de certaines commandes n'a pas
 * pu être vérifié auprès de SasPay (non affichées, pour ne jamais relancer quelqu'un qui a peut-être
 * payé). Rien ne s'affiche quand tout est normal.
 */
export function FollowUpNotices({
  recovered,
  unverified,
}: {
  recovered: number;
  unverified: number;
}) {
  return (
    <>
      {recovered > 0 ? (
        <p
          role="status"
          className="bg-success-bg text-success-text mb-5 rounded-md px-4 py-3 text-sm"
        >
          {recovered === 1
            ? "Un client vient de payer : sa commande est réglée et a été retirée de la liste."
            : `${recovered} clients viennent de payer : leurs commandes sont réglées et ont été retirées de la liste.`}
        </p>
      ) : null}
      {unverified > 0 ? (
        <p
          role="status"
          className="bg-warning-bg text-warning-text mb-5 rounded-md px-4 py-3 text-sm"
        >
          {unverified === 1
            ? "Le paiement d'une commande n'a pas pu être vérifié auprès de SasPay : elle n'est pas affichée pour ne pas relancer un client qui a peut-être payé."
            : `Le paiement de ${unverified} commandes n'a pas pu être vérifié auprès de SasPay : elles ne sont pas affichées pour ne pas relancer des clients qui ont peut-être payé.`}{" "}
          Rechargez la page dans un instant.
        </p>
      ) : null}
    </>
  );
}
